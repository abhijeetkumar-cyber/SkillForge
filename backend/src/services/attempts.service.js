/**
 * Attempts (Phase 7): the attempt rules of an assessment, and extra attempts from staff.
 * The backend of attemptInfo() in client/src/services/courseLearningService.js and of
 * client/src/services/attemptGrantService.js.
 *
 *   GET  /users/:userId/locked-assessments                 listLockedAssessments
 *   POST /users/:userId/assessments/:activityId/attempts   grantExtraAttempt
 *
 * A quiz, an assignment or a practical task can limit the tries (maxAttempts, null = no limit)
 * and can forbid a retake (retakeAllowed: false = one try). A quiz try is a graded QuizAttempt;
 * an assignment's tries are its hand-ins (Submission rows). Each staff grant adds one try to an
 * assessment that has a limit. A trainee with no tries left who has not passed is stuck: staff
 * give one more try. Who: an admin, the trainee's manager or trainer, or the trainer of the course.
 */

const mongoose = require('mongoose');
const { Activity, Course, Enrollment, ActivityProgress, QuizAttempt, Submission, AttemptGrant } = require('../models');
const { ROLES, ACTIVITY_TYPES, ASSESSMENT_TYPES, ACTIVITY_TYPE_LABELS, REVIEW_STATUS } = require('../models/enums');
const { ApiError } = require('../utils/ApiError');
const { canAssignCourse, findVisibleUser, sameId } = require('./access.service');
const { recordAudit } = require('./audit.service');

/** { activityId: count } of one user's rows in a collection, for these activity ids. */
async function countByActivity(model, userId, activityIds, extra = {}) {
  if (activityIds.length === 0) return new Map();
  const rows = await model.aggregate([
    { $match: { userId: new mongoose.Types.ObjectId(String(userId)), activityId: { $in: activityIds.map((id) => new mongoose.Types.ObjectId(String(id))) }, ...extra } },
    { $group: { _id: '$activityId', count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.count]));
}

/** The rule of one assessment from its counts (the mock's attemptInfo). */
function infoOf(activity, used, grants) {
  const retakeAllowed = activity.retakeAllowed ?? true;
  // No retake means one try, whatever the limit says.
  const base = retakeAllowed ? (activity.maxAttempts ?? null) : 1;
  const extra = base === null ? 0 : grants;
  const max = base === null ? null : base + extra;
  const left = max === null ? null : Math.max(0, max - used);
  return { used, max, left, retakeAllowed, extra, canAttempt: left === null || left > 0 };
}

/**
 * { activityId: { used, max, left, retakeAllowed, extra, canAttempt } } for the assessments
 * among these activities (lessons and videos have no entry). Three queries for any number.
 */
async function attemptInfoMap(userId, activities) {
  const assessments = activities.filter((activity) => ASSESSMENT_TYPES.includes(activity.type));
  const quizIds = assessments.filter((activity) => activity.type === ACTIVITY_TYPES.QUIZ).map((activity) => activity._id);
  const handInIds = assessments.filter((activity) => activity.type !== ACTIVITY_TYPES.QUIZ).map((activity) => activity._id);
  const [quizCounts, handInCounts, grantCounts] = await Promise.all([
    countByActivity(QuizAttempt, userId, quizIds),
    countByActivity(Submission, userId, handInIds),
    countByActivity(AttemptGrant, userId, assessments.map((activity) => activity._id)),
  ]);
  return new Map(
    assessments.map((activity) => {
      const id = String(activity._id);
      const used = (activity.type === ACTIVITY_TYPES.QUIZ ? quizCounts : handInCounts).get(id) ?? 0;
      return [id, infoOf(activity, used, grantCounts.get(id) ?? 0)];
    }),
  );
}

/** The attempt rule of one activity for a user, or null for a lesson or a video. */
async function attemptInfo(userId, activity) {
  return (await attemptInfoMap(userId, [activity])).get(String(activity._id)) ?? null;
}

/** 409 NO_ATTEMPTS_LEFT when the user has no tries left for this assessment. Returns the rule. */
async function requireAttemptLeft(userId, activity) {
  const info = await attemptInfo(userId, activity);
  if (info && !info.canAttempt) {
    const message =
      info.retakeAllowed || info.extra > 0
        ? `You used all ${info.max} attempts. Ask your trainer for another attempt.`
        : 'This assessment allows one attempt only. Ask your trainer for another attempt.';
    throw new ApiError({ status: 409, code: 'NO_ATTEMPTS_LEFT', message });
  }
  return info;
}

/** true when the viewer may give this trainee another try in this course. */
const canGrant = (viewer, trainee, course) => canAssignCourse(viewer, trainee) || (viewer.role === ROLES.TRAINER && sameId(course?.trainerId, viewer._id));

/**
 * The assessments of a trainee's open courses with no tries left, not completed, and no
 * hand-in waiting for review: [{ activity, info }] (the mock's lockedOf).
 */
async function lockedOf(trainee) {
  const open = await Enrollment.find({ userId: trainee._id, completedAt: null }).select('courseId').lean();
  if (open.length === 0) return [];
  const activities = await Activity.find({
    courseId: mongoose.trusted({ $in: open.map((row) => row.courseId) }),
    type: mongoose.trusted({ $in: ASSESSMENT_TYPES }),
  })
    .select('courseId type title maxAttempts retakeAllowed order')
    .sort({ courseId: 1, order: 1 })
    .lean();
  const ids = activities.map((activity) => activity._id);
  const [done, pending, infos] = await Promise.all([
    ActivityProgress.find({ userId: trainee._id, activityId: mongoose.trusted({ $in: ids }), completedAt: mongoose.trusted({ $ne: null }) }).select('activityId').lean(),
    Submission.find({ userId: trainee._id, activityId: mongoose.trusted({ $in: ids }), status: REVIEW_STATUS.PENDING }).select('activityId').lean(),
    attemptInfoMap(trainee._id, activities),
  ]);
  const doneIds = new Set(done.map((row) => String(row.activityId)));
  const pendingIds = new Set(pending.map((row) => String(row.activityId)));
  return activities
    .filter((activity) => !doneIds.has(String(activity._id)) && !pendingIds.has(String(activity._id)))
    .map((activity) => ({ activity, info: infos.get(String(activity._id)) }))
    .filter(({ info }) => info && !info.canAttempt);
}

/**
 * GET /users/:userId/locked-assessments (staff; the route checks the role)
 * 200: { items: [{ activity: { id, title, type, typeLabel }, course: { id, title }, used, max, extra, canGrant }] }
 * 404 USER_NOT_FOUND
 */
async function listLockedAssessments(viewer, userId) {
  const trainee = await findVisibleUser(viewer, userId);
  const locked = await lockedOf(trainee);
  const courses = await Course.find({ _id: mongoose.trusted({ $in: locked.map(({ activity }) => activity.courseId) }) }).select('title trainerId').lean();
  const courseOf = new Map(courses.map((course) => [String(course._id), course]));
  return {
    items: locked.map(({ activity, info }) => {
      const course = courseOf.get(String(activity.courseId)) ?? null;
      return {
        activity: { id: String(activity._id), title: activity.title, type: activity.type, typeLabel: ACTIVITY_TYPE_LABELS[activity.type] ?? activity.type },
        course: course ? { id: String(course._id), title: course.title } : null,
        used: info.used,
        max: info.max,
        extra: info.extra,
        canGrant: canGrant(viewer, trainee, course),
      };
    }),
  };
}

/**
 * POST /users/:userId/assessments/:activityId/attempts  Body: { note } (optional, 300 characters or fewer)
 * 201: { activityId, max, left, grantedBy }
 * 403 FORBIDDEN (not allowed for this trainee or course)   404 USER_NOT_FOUND, ACTIVITY_NOT_FOUND
 * 409 ATTEMPTS_LEFT (the trainee still has a try, or the assessment has no limit)
 */
async function grantExtraAttempt(viewer, userId, activityId, { note = '' }, { ctx } = {}) {
  const trainee = await findVisibleUser(viewer, userId);
  const activity = mongoose.isValidObjectId(activityId) ? await Activity.findById(activityId).select('courseId type title maxAttempts retakeAllowed').lean() : null;
  if (!activity || !ASSESSMENT_TYPES.includes(activity.type)) {
    throw new ApiError({ status: 404, code: 'ACTIVITY_NOT_FOUND', message: 'This assessment does not exist.' });
  }
  const course = await Course.findById(activity.courseId).select('title trainerId').lean();
  if (!canGrant(viewer, trainee, course)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only an admin, the trainee’s manager or trainer, or the trainer of the course can give another attempt.' });
  }
  // Only when the trainee is really stuck: a try left (or no limit) needs nothing.
  if (!(await lockedOf(trainee)).some((item) => String(item.activity._id) === String(activity._id))) {
    throw new ApiError({ status: 409, code: 'ATTEMPTS_LEFT', message: `${trainee.name} can still try this assessment.` });
  }
  await AttemptGrant.create({ userId: trainee._id, courseId: activity.courseId, activityId: activity._id, grantedById: viewer._id, note: note.trim() });
  await recordAudit({ actor: viewer, action: 'attempt.grant', target: { type: 'user', id: trainee._id }, changes: { activityId: String(activity._id) }, ctx });
  const info = await attemptInfo(trainee._id, activity);
  return { activityId: String(activity._id), max: info.max, left: info.left, grantedBy: viewer.name };
}

module.exports = { attemptInfoMap, attemptInfo, requireAttemptLeft, listLockedAssessments, grantExtraAttempt };
