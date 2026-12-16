/**
 * Submissions and reviews (Phase 7): the backend of client/src/services/submissionService.js.
 *
 *   GET  /submissions?status=&courseId=&traineeId=   listSubmissions     staff: their review queue
 *   GET  /submissions/:id                            getSubmission
 *   POST /submissions/:id/review                     reviewSubmission    { decision, marks, feedback }
 *   GET  /users/me/submissions                       listMySubmissions   the trainee's own hand-ins
 *
 * A trainee hands in an assignment, a practical task, or a quiz with short answers
 * (courseLearning.service.js calls recordSubmission in its transaction). The work counts as
 * done for the order of the course at once; the course completes only when every piece passed.
 * A returned piece becomes the trainee's current activity again.
 *
 * Who reviews: the trainer of the course, the trainee's own trainer, the trainee's manager, or an
 * admin (decision D8, 2026-12-13; the manager added on 2026-12-15 at the learner's request).
 * Who sees: the reviewers and the trainee. "Not yours to see" answers the same 404 as "does not exist".
 */

const mongoose = require('mongoose');
const { Submission, Course, Activity, User, Department, Enrollment, ActivityProgress, File } = require('../models');
const { ROLES, REVIEW_STATUS, ACTIVITY_TYPES, QUESTION_KINDS, QUIZ_PASS_PERCENT, NOTIFICATION_TYPES } = require('../models/enums');
const { ApiError } = require('../utils/ApiError');
const { canViewProfile, isTrainee, sameId } = require('./access.service');
const { trusted } = require('./enrollmentView');
const { activityDueAt, syncEnrollment } = require('./progress.service');
const { registerFileAccess } = require('./file.service');
const { notifyLater } = require('./notification.service');
const { recordAudit } = require('./audit.service');
const { idOf, iso, nameRef } = require('./presenters');

const submissionNotFound = () => new ApiError({ status: 404, code: 'SUBMISSION_NOT_FOUND', message: 'This submission does not exist, or you cannot see it.' });

// ---------------------------------------------------------------------------
// Who reviews and who sees
// ---------------------------------------------------------------------------

/**
 * true when the viewer may review this work: an admin, the trainer of the course, the trainee's
 * trainer, or the trainee's manager (a manager reviews the work of their own team only).
 */
function canReview(viewer, { course, trainee }) {
  if (viewer.role === ROLES.ADMIN) return true;
  if (viewer.role === ROLES.MANAGER) return Boolean(trainee) && isTrainee(trainee) && sameId(trainee.managerId, viewer._id);
  if (viewer.role !== ROLES.TRAINER) return false;
  return sameId(course?.trainerId, viewer._id) || sameId(trainee?.trainerId, viewer._id);
}

/** true when the viewer may see this work: the trainee, a reviewer, or staff who may see the trainee. */
function canSee(viewer, submission, parts) {
  if (sameId(submission.userId, viewer._id) || canReview(viewer, parts)) return true;
  return Boolean(parts.trainee) && !isTrainee(viewer) && canViewProfile(viewer, parts.trainee);
}

/**
 * The submissions a staff member may see, as a filter (null: none). The same rule as canSee():
 * admin all; trainer the work in their courses and from their trainees; manager their team.
 */
async function scopeFilter(viewer) {
  if (viewer.role === ROLES.ADMIN) return {};
  if (viewer.role === ROLES.TRAINER) {
    const [courses, trainees] = await Promise.all([
      Course.find({ trainerId: viewer._id }).select('_id').lean(),
      User.find({ role: ROLES.EMPLOYEE, trainerId: viewer._id }).select('_id').lean(),
    ]);
    // sanitizeFilter: the $or AND each $in inside it must be marked trusted (enrollmentView's trusted()).
    return mongoose.trusted({ $or: [{ courseId: trusted(courses.map((row) => row._id)) }, { userId: trusted(trainees.map((row) => row._id)) }] });
  }
  if (viewer.role === ROLES.MANAGER) {
    const team = await User.find({ managerId: viewer._id }).select('_id').lean();
    return { userId: trusted(team.map((row) => row._id)) };
  }
  return null;
}

/** The courses, activities, trainees and reviewers of these submissions, by id. */
async function partsOf(submissions) {
  const [courses, activities, people, enrollments] = await Promise.all([
    Course.find({ _id: trusted(submissions.map((row) => row.courseId)) }).select('title trainerId').lean(),
    Activity.find({ _id: trusted(submissions.map((row) => row.activityId)) }).lean(),
    User.find({ _id: trusted(submissions.flatMap((row) => [row.userId, row.reviewedById])) }).select('name role employeeId jobTitle departmentId managerId trainerId status email').lean(),
    Enrollment.find(
      mongoose.trusted({ $or: submissions.length ? submissions.map((row) => ({ userId: row.userId, courseId: row.courseId })) : [{ _id: null }] }),
    )
      .select('userId courseId startDate assignedAt')
      .lean(),
  ]);
  const byId = (rows) => new Map(rows.map((row) => [String(row._id), row]));
  return {
    courses: byId(courses),
    activities: byId(activities),
    people: byId(people),
    enrollments: new Map(enrollments.map((row) => [`${row.userId}:${row.courseId}`, row])),
  };
}

/** The course, activity and trainee of one submission. */
const partOf = (submission, lookups) => ({
  course: lookups.courses.get(String(submission.courseId)) ?? null,
  activity: lookups.activities.get(String(submission.activityId)) ?? null,
  trainee: lookups.people.get(String(submission.userId)) ?? null,
});

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

/** The marks needed to pass, from the pass mark. */
const passMarksOf = (maxMarks, passPercent) => Math.ceil((maxMarks * passPercent) / 100);

/** The short form of a submission for lists (the mock's toListItem). */
function toListItem(submission, viewer, lookups) {
  const parts = partOf(submission, lookups);
  const { course, activity, trainee } = parts;
  const enrollment = lookups.enrollments.get(`${submission.userId}:${submission.courseId}`);
  const dueAt = activityDueAt(activity, enrollment);
  return {
    id: idOf(submission),
    trainee: trainee ? { id: idOf(trainee), name: trainee.name, employeeId: trainee.employeeId ?? null } : null,
    course: course ? { id: idOf(course), title: course.title } : null,
    activity: activity
      ? { id: idOf(activity), title: activity.title, type: activity.type }
      : { id: idOf(submission.activityId), title: 'Deleted item', type: submission.activityType },
    attempt: submission.attempt,
    status: submission.status,
    submittedAt: iso(submission.submittedAt),
    dueAt: iso(dueAt),
    // Handed in after the deadline.
    isLate: Boolean(dueAt) && submission.submittedAt > dueAt,
    marks: submission.marks,
    maxMarks: submission.maxMarks,
    reviewedAt: iso(submission.reviewedAt),
    canReview: canReview(viewer, parts) && submission.status === REVIEW_STATUS.PENDING,
  };
}

/** The newest hand-in of a trainee for an activity, in the shape the trainee sees, or null. */
async function latestSubmissionOf(userId, activityId) {
  const latest = await Submission.findOne({ userId, activityId }).sort({ submittedAt: -1, attempt: -1 }).lean();
  if (!latest) return null;
  const reviewer = latest.reviewedById ? await User.findById(latest.reviewedById).select('name').lean() : null;
  return {
    id: idOf(latest),
    attempt: latest.attempt,
    status: latest.status,
    submittedAt: iso(latest.submittedAt),
    marks: latest.marks,
    maxMarks: latest.maxMarks,
    feedback: latest.feedback,
    reviewedAt: iso(latest.reviewedAt),
    reviewedBy: nameRef(reviewer),
  };
}

// ---------------------------------------------------------------------------
// Hand in (called by courseLearning.service.js inside its transaction)
// ---------------------------------------------------------------------------

/**
 * Saves a hand-in. Returns the new row. The attempt number is one more than the trainee's
 * earlier hand-ins of this activity; two hand-ins at the same moment meet the unique index.
 */
async function recordSubmission({ user, activity, text = null, link = null, fileId = null, answers = null, autoScore = null, courseVersion = null, now = new Date() }) {
  const attempt = (await Submission.countDocuments({ userId: user._id, activityId: activity._id })) + 1;
  const shortQuestions = (activity.questions ?? []).filter((question) => question.kind === QUESTION_KINDS.SHORT_ANSWER);
  // Quiz: one mark per short-answer question. Assignment and practical task: the activity's marks.
  const maxMarks = activity.type === ACTIVITY_TYPES.QUIZ ? shortQuestions.length : (activity.marks ?? 10);
  const [row] = await Submission.create(
    [
      {
        userId: user._id,
        courseId: activity.courseId,
        activityId: activity._id,
        activityType: activity.type,
        attempt,
        courseVersion,
        text,
        link,
        fileId,
        answers,
        autoScore,
        maxMarks,
        snapshot: {
          title: activity.title,
          prompt: activity.prompt ?? null,
          instructions: activity.instructions ?? '',
          checklist: activity.checklist ?? [],
          passPercent: activity.passPercent ?? QUIZ_PASS_PERCENT,
          questionCount: activity.questions?.length ?? 0,
          shortQuestions: shortQuestions.map((question) => ({ id: question.id, text: question.text, guidance: question.guidance ?? '' })),
        },
        submittedAt: now,
      },
    ],
    { ordered: true },
  );
  return row;
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------

// The most rows one list answer holds (scalability audit 2026-12-15).
const LIST_LIMIT = 500;

/**
 * GET /submissions?status=pending|passed|returned|all&courseId=&traineeId= (staff; the route checks the role)
 * 200: { items: [submission], summary: { pending, passed, returned } }
 * Pending work: the oldest first (it has waited longest). Reviewed work: the newest first.
 */
async function listSubmissions(viewer, { status = REVIEW_STATUS.PENDING, courseId = '', traineeId = '' } = {}) {
  const scope = (await scopeFilter(viewer)) ?? {};
  // The filters run in the database, with a cap (scalability audit 2026-12-15): before, every
  // submission the viewer may see was loaded and filtered in memory, all of them for an admin.
  const badId = (value) => value && !mongoose.isValidObjectId(value);
  const extra = {};
  if (status !== 'all') extra.status = status;
  if (courseId) extra.courseId = badId(courseId) ? null : new mongoose.Types.ObjectId(courseId);
  if (traineeId) extra.userId = badId(traineeId) ? null : new mongoose.Types.ObjectId(traineeId);
  const filter = mongoose.trusted({ $and: [scope, extra] });
  const order = status === REVIEW_STATUS.PENDING ? 1 : -1;
  // countDocuments (not an aggregate): Mongoose turns the scope's text ids into ObjectIds only in queries.
  const countOf = (value) => Submission.countDocuments(mongoose.trusted({ $and: [scope, { status: value }] }));
  const [rows, pending, passed, returned] = await Promise.all([
    Submission.find(filter).sort({ submittedAt: order, _id: order }).limit(LIST_LIMIT + 1).lean(),
    countOf(REVIEW_STATUS.PENDING),
    countOf(REVIEW_STATUS.PASSED),
    countOf(REVIEW_STATUS.RETURNED),
  ]);
  const items = rows.slice(0, LIST_LIMIT);
  const lookups = await partsOf(items);
  return {
    items: items.map((row) => toListItem(row, viewer, lookups)),
    summary: { pending, passed, returned },
    // true when more than LIST_LIMIT rows match: narrow the list with a course or a trainee.
    hasMore: rows.length > LIST_LIMIT,
  };
}

/** GET /users/me/submissions → 200 { items: [submission + feedback] } (newest first) */
async function listMySubmissions(viewer) {
  const rows = await Submission.find({ userId: viewer._id }).sort({ submittedAt: -1 }).lean();
  const lookups = await partsOf(rows);
  return { items: rows.map((row) => ({ ...toListItem(row, viewer, lookups), feedback: row.feedback })) };
}

/** A submission the viewer may see, with its parts, or 404. */
async function requireVisibleSubmission(viewer, id) {
  const submission = mongoose.isValidObjectId(id) ? await Submission.findById(id).lean() : null;
  if (!submission) throw submissionNotFound();
  const lookups = await partsOf([submission]);
  const parts = partOf(submission, lookups);
  if (!canSee(viewer, submission, parts)) throw submissionNotFound();
  return { submission, lookups, parts };
}

/**
 * GET /submissions/:id
 * 200: { submission (with text, link, file, answers with the questions), trainee, activity (prompt,
 *        checklist, pass mark), earlierAttempts, permissions: { canReview } }
 * 404 SUBMISSION_NOT_FOUND (also when the viewer may not see it)
 */
async function getSubmission(viewer, id) {
  const { submission, lookups, parts } = await requireVisibleSubmission(viewer, id);
  return submissionView(viewer, submission, lookups, parts);
}

/** The full view of one submission (the mock's getSubmission answer). */
async function submissionView(viewer, submission, lookups, parts) {
  const { activity: current, trainee } = parts;
  const snap = submission.snapshot ?? null;
  const reviewer = submission.reviewedById ? lookups.people.get(String(submission.reviewedById)) : null;
  const [file, department, earlier] = await Promise.all([
    submission.fileId ? File.findById(submission.fileId).select('name size mimeType').lean() : null,
    trainee?.departmentId ? Department.findById(trainee.departmentId).select('name').lean() : null,
    Submission.find({ userId: submission.userId, activityId: submission.activityId, _id: mongoose.trusted({ $ne: submission._id }) })
      .sort({ submittedAt: -1 })
      .lean(),
  ]);
  const shortQuestions = snap?.shortQuestions?.length ? snap.shortQuestions : (current?.questions ?? []).filter((question) => question.kind === QUESTION_KINDS.SHORT_ANSWER);
  const passPercent = snap?.passPercent ?? current?.passPercent ?? QUIZ_PASS_PERCENT;
  const activity = current
    ? {
        id: idOf(current),
        type: current.type,
        // The task as it was at hand-in (the trainer may have edited it since).
        title: snap?.title || current.title,
        prompt: snap ? snap.prompt : (current.prompt ?? null),
        instructions: snap ? snap.instructions : (current.instructions ?? ''),
        checklist: snap ? snap.checklist : (current.checklist ?? []),
        changedSinceSubmission: Boolean(
          snap && (snap.prompt !== (current.prompt ?? null) || snap.title !== current.title || snap.questionCount !== (current.questions?.length ?? 0)),
        ),
        passPercent,
        passMarks: passMarksOf(submission.maxMarks, passPercent),
      }
    : null;
  return {
    submission: {
      ...toListItem(submission, viewer, lookups),
      text: submission.text,
      link: submission.link,
      file: file ? { id: idOf(file), name: file.name, size: file.size, mimeType: file.mimeType } : null,
      answers: submission.answers
        ? shortQuestions.map((question) => ({ questionId: question.id, question: question.text, guidance: question.guidance ?? '', answer: submission.answers[question.id] ?? '' }))
        : null,
      autoScore: submission.autoScore,
      feedback: submission.feedback,
      reviewedBy: nameRef(reviewer),
    },
    trainee: trainee
      ? { id: idOf(trainee), name: trainee.name, employeeId: trainee.employeeId ?? null, jobTitle: trainee.jobTitle, department: department ? nameRef(department) : null }
      : null,
    activity,
    earlierAttempts: earlier.map((row) => ({
      id: idOf(row),
      attempt: row.attempt,
      status: row.status,
      marks: row.marks,
      maxMarks: row.maxMarks,
      feedback: row.feedback,
      submittedAt: iso(row.submittedAt),
    })),
    permissions: { canReview: canReview(viewer, parts) && submission.status === REVIEW_STATUS.PENDING },
  };
}

/**
 * POST /submissions/:id/review  Body: { decision: passed | returned, marks, feedback }
 * passed:   the marks (or, for a quiz, the whole score) must reach the pass mark; the course
 *           completes when nothing else waits (with its certificate, in the same transaction).
 * returned: the activity is the trainee's current objective again; feedback is required.
 * After the commit the trainee gets the "submission reviewed" email.
 * 200: the getSubmission answer
 * 403 FORBIDDEN (not a reviewer)   404 SUBMISSION_NOT_FOUND   409 ALREADY_REVIEWED   422 VALIDATION_ERROR, BELOW_PASS_MARK
 */
async function reviewSubmission(viewer, id, values, { ctx } = {}) {
  const { submission, parts } = await requireVisibleSubmission(viewer, id);
  if (!canReview(viewer, parts)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only the trainer of the course, the trainee’s trainer or manager, or an admin, can review this work.' });
  }
  if (submission.status !== REVIEW_STATUS.PENDING) throw alreadyReviewed();
  if (values.marks > submission.maxMarks) {
    throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: `Give ${submission.maxMarks} marks or fewer.`, field: 'marks' });
  }
  const passPercent = submission.snapshot?.passPercent ?? parts.activity?.passPercent ?? QUIZ_PASS_PERCENT;
  // A quiz: the final score counts the questions marked at once and the short answers together.
  let quizScore = null;
  if (submission.activityType === ACTIVITY_TYPES.QUIZ) {
    const total = submission.snapshot?.questionCount || parts.activity?.questions?.length || submission.maxMarks;
    const autoCount = total - submission.maxMarks;
    const autoCorrect = Math.round(((submission.autoScore ?? 0) * autoCount) / 100);
    quizScore = total === 0 ? 0 : Math.round(((autoCorrect + values.marks) / total) * 100);
  }
  if (values.decision === REVIEW_STATUS.PASSED) {
    const passes = quizScore !== null ? quizScore >= passPercent : values.marks >= passMarksOf(submission.maxMarks, passPercent);
    if (!passes) {
      const needed = quizScore !== null ? `${passPercent}%` : `${passMarksOf(submission.maxMarks, passPercent)} of ${submission.maxMarks} marks`;
      throw new ApiError({ status: 422, code: 'BELOW_PASS_MARK', message: `This is below the pass mark (${needed}). Return it for changes instead.`, field: 'marks' });
    }
  }

  const now = new Date();
  await mongoose.connection.transaction(async () => {
    // Only a submission still pending: a second reviewer at the same moment gets 409.
    const updated = await Submission.findOneAndUpdate(
      { _id: submission._id, status: REVIEW_STATUS.PENDING },
      { $set: { status: values.decision, marks: values.marks, feedback: values.feedback, reviewedAt: now, reviewedById: viewer._id } },
      { returnDocument: 'after' },
    );
    if (!updated) throw alreadyReviewed();
    const rowFilter = { userId: submission.userId, activityId: submission.activityId, submissionId: submission._id };
    if (values.decision === REVIEW_STATUS.PASSED) {
      // Passed: a quiz gets its final score; then the course may be complete.
      if (quizScore !== null) await ActivityProgress.updateOne(rowFilter, { $set: { score: quizScore } });
    } else {
      // Returned: the activity opens again as the trainee's current objective (the start time stays).
      await ActivityProgress.updateOne(rowFilter, { $set: { completedAt: null, score: null, xp: 0, submissionId: null } });
    }
    await syncEnrollment(submission.userId, submission.courseId);
  });

  notifyReviewed(viewer, submission, parts, values);
  await recordAudit({ actor: viewer, action: 'submission.review', target: { type: 'submission', id: submission._id }, changes: { decision: values.decision, marks: values.marks }, ctx });
  return getSubmission(viewer, id);
}

const alreadyReviewed = () => new ApiError({ status: 409, code: 'ALREADY_REVIEWED', message: 'This work was already reviewed.' });

/** The "submission reviewed" email to the trainee, after the commit (never to a deactivated account). */
function notifyReviewed(viewer, submission, { course, trainee }, values) {
  if (!trainee || trainee.status !== 'active') return;
  const title = submission.snapshot?.title ?? 'Your work';
  const passed = values.decision === REVIEW_STATUS.PASSED;
  notifyLater({
    user: trainee,
    type: NOTIFICATION_TYPES.SUBMISSION_REVIEWED,
    title: passed ? `Passed: ${title}` : `Changes needed: ${title}`,
    body: passed ? `${viewer.name} passed your work in ${course?.title ?? 'your course'}.` : `${viewer.name} returned your work. Make the changes and hand it in again.`,
    link: `/courses/${submission.courseId}/learn/${submission.activityId}`,
    email: {
      template: 'submissionReviewed',
      data: {
        reviewerName: viewer.name,
        title: submission.snapshot?.title ?? 'Your work',
        courseTitle: course?.title ?? 'your course',
        courseId: String(submission.courseId),
        activityId: String(submission.activityId),
        decision: values.decision,
        marks: values.marks,
        maxMarks: submission.maxMarks,
        feedback: values.feedback,
      },
    },
  });
}

// A hand-in file opens for everyone who may see the submission (the mock's registerFileAccess rule).
registerFileAccess(async (user, file) => {
  const rows = await Submission.find({ fileId: file._id }).lean();
  if (rows.length === 0) return false;
  const lookups = await partsOf(rows);
  return rows.some((row) => canSee(user, row, partOf(row, lookups)));
});

module.exports = { recordSubmission, latestSubmissionOf, listSubmissions, listMySubmissions, getSubmission, reviewSubmission, canReview, scopeFilter };
