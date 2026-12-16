/**
 * The progress "store" (Phase 7): the backend of client/src/services/activityProgressStore.js.
 *
 * ActivityProgress rows say what a trainee did with each activity. The Enrollment keeps a
 * SUMMARY of them (lesson count, dates, average score, "awaiting review"), because every
 * list of assignments reads the enrollment, not the rows. syncEnrollment() rebuilds that
 * summary after every change, and completes the course (with its certificate) when:
 *   every activity of the live course is done, AND every piece of handed-in work passed.
 * A completed course stays completed (it is locked), even when the trainer adds activities later.
 *
 * Call syncEnrollment() INSIDE the transaction that changed the rows: the change, the new
 * summary and the certificate are saved together, or not at all.
 */

const mongoose = require('mongoose');
const { Activity, Module, Course, Enrollment, ActivityProgress, Submission, Certificate } = require('../models');
const { REVIEW_STATUS } = require('../models/enums');
const { env } = require('../config/env');
const { logger } = require('../utils/logger');
const { endOfDayAfter, addMonths } = require('../utils/dates');

// The activity fields the learning lists need (no reading text, no questions).
const OUTLINE_FIELDS = 'moduleId order type title description minutes videoFileId videoUrl durationSeconds dueInDays maxAttempts retakeAllowed';

/** The modules and activities of a live course, in order (light fields only). */
async function outlineOf(courseId) {
  const [modules, activities] = await Promise.all([
    Module.find({ courseId }).sort({ order: 1 }).lean(),
    Activity.find({ courseId }).select(OUTLINE_FIELDS).sort({ order: 1 }).lean(),
  ]);
  const finalIds = new Set(modules.filter((module) => module.isFinal).map((module) => String(module._id)));
  for (const activity of activities) activity.isFinal = finalIds.has(String(activity.moduleId));
  return { modules, activities };
}

/** The trainee's progress rows in a course, by activity id. */
async function progressOf(userId, courseId) {
  const rows = await ActivityProgress.find({ userId, courseId }).lean();
  return new Map(rows.map((row) => [String(row.activityId), row]));
}

/** The completed rows among these, oldest completion first (only activities of the live course). */
function completedRows(progress, activities) {
  return activities
    .map((activity) => progress.get(String(activity._id)))
    .filter((row) => row?.completedAt)
    .sort((a, b) => a.completedAt - b.completedAt);
}

/** The first activity not done, or null: the trainee's current objective (none in a completed course). */
function currentActivityOf(activities, progress, enrollment) {
  if (enrollment?.completedAt) return null;
  return activities.find((activity) => !progress.get(String(activity._id))?.completedAt) ?? null;
}

/**
 * The deadline of an assessment for one enrollment, or null: the end of the day that is
 * dueInDays after the start date (or the assign date), in APP_TIMEZONE (the mock's activityDueAt).
 */
function activityDueAt(activity, enrollment) {
  if (!activity?.dueInDays || !enrollment) return null;
  return endOfDayAfter(enrollment.startDate ?? enrollment.assignedAt ?? new Date(), activity.dueInDays, env.APP_TIMEZONE);
}

/** The review status of each submission id among these rows ({ id: status }). */
async function reviewStatuses(rows) {
  const ids = rows.map((row) => row.submissionId).filter(Boolean);
  if (ids.length === 0) return new Map();
  const submissions = await Submission.find({ _id: mongoose.trusted({ $in: ids }) }).select('status').lean();
  return new Map(submissions.map((submission) => [String(submission._id), submission.status]));
}

/**
 * Makes the enrollment agree with the trainee's progress rows (the mock's syncEnrollment):
 * the lesson count, the dates, "awaiting review", and the completion with its certificate.
 * Returns the saved enrollment (plain object), or null when there is none.
 */
async function syncEnrollment(userId, courseId) {
  const enrollment = await Enrollment.findOne({ userId, courseId });
  const course = await Course.findById(courseId).select('certificateValidMonths').lean();
  if (!enrollment || !course) return null;
  const activityIds = (await Activity.find({ courseId }).select('_id').lean()).map((row) => String(row._id));
  const lessonCount = activityIds.length;
  const live = new Set(activityIds);
  const rows = (await ActivityProgress.find({ userId, courseId, completedAt: mongoose.trusted({ $ne: null }) }).lean())
    .filter((row) => live.has(String(row.activityId)))
    .sort((a, b) => a.completedAt - b.completedAt);

  // The count the lists show as progress. A completed course keeps its full count.
  enrollment.completedLessonCount = enrollment.completedAt ? lessonCount : Math.min(rows.length, lessonCount);
  if (rows.length === 0) {
    // Nothing done (for example the only completion was returned by the trainer).
    enrollment.awaitingReview = false;
    await enrollment.save();
    return enrollment.toObject();
  }
  const latest = rows[rows.length - 1].completedAt;
  enrollment.lastActivityAt = latest;
  enrollment.startedAt ??= rows[0].completedAt;
  const allDone = rows.length >= lessonCount;
  // Handed-in work that has not passed yet (waiting, or returned and not handed in again).
  const statuses = await reviewStatuses(rows);
  const openReviews = rows.filter((row) => row.submissionId && statuses.get(String(row.submissionId)) !== REVIEW_STATUS.PASSED).length;
  enrollment.awaitingReview = !enrollment.completedAt && allDone && openReviews > 0;

  if (allDone && openReviews === 0 && !enrollment.completedAt) {
    // Completed: the date of the last completion and the average of the scores.
    enrollment.completedAt = latest;
    const scores = rows.map((row) => row.score).filter((score) => score !== null && score !== undefined);
    if (scores.length > 0) enrollment.quizScore = Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
    // One certificate per completed assignment ($setOnInsert: a second run changes nothing).
    const expiresAt = course.certificateValidMonths ? addMonths(latest, course.certificateValidMonths) : null;
    await Certificate.updateOne(
      { enrollmentId: enrollment._id },
      { $setOnInsert: { userId, courseId, issuedAt: latest, expiresAt } },
      { upsert: true },
    );
  }
  await enrollment.save();
  return enrollment.toObject();
}

// How many enrollments are rechecked at the same time after a publish.
const RECHECK_BATCH = 5;

/**
 * Rechecks every enrollment of a course after the trainer published a new version (the
 * mock's syncCourseEnrollments): new activities make "all done" false again; removed ones
 * may complete a course.
 * Each enrollment has its own short transaction (audit finding M-9): one transaction for all of them
 * passes MongoDB's 60-second limit on a large course, and then nothing at all is updated. The course is
 * already published here, so one enrollment that fails is logged and does not stop the others; it is
 * corrected the next time the trainee completes something. Returns { checked, failed }.
 */
async function recheckCourse(courseId) {
  const enrollments = await Enrollment.find({ courseId }).select('userId').lean();
  let failed = 0;
  for (let start = 0; start < enrollments.length; start += RECHECK_BATCH) {
    const batch = enrollments.slice(start, start + RECHECK_BATCH);
    const results = await Promise.allSettled(batch.map((row) => mongoose.connection.transaction(() => syncEnrollment(row.userId, courseId))));
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') return;
      failed += 1;
      logger.error({ err: result.reason, courseId: String(courseId), enrollmentId: String(batch[index]._id) }, 'Recheck after publish failed');
    });
  }
  return { checked: enrollments.length, failed };
}

module.exports = { outlineOf, progressOf, completedRows, currentActivityOf, activityDueAt, syncEnrollment, recheckCourse };
