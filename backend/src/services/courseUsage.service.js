/**
 * What trainees have done with a course: the numbers the course builder needs
 * to keep learner history safe ("an activity a trainee completed cannot be
 * removed", "a course somebody has cannot go back to draft").
 *
 *   course assignments (enrollments)        Phase 6
 *   completed activities (progress)         Phase 7
 *   handed-in work (submissions)            Phase 7
 * The course builder calls only these functions, so it did not change when the
 * learning rules came.
 */

const mongoose = require('mongoose');
const { Enrollment, ActivityProgress, Submission, QuizAttempt } = require('../models');

const EMPTY_ASSIGNMENTS = Object.freeze({ total: 0, completed: 0, inProgress: 0, notStarted: 0 });

/** { courseId: { total, completed, inProgress, notStarted } } for these courses (one aggregation). */
async function assignmentNumbersByCourse(courseIds) {
  const numbers = new Map(courseIds.map((id) => [String(id), { ...EMPTY_ASSIGNMENTS }]));
  if (courseIds.length === 0) return numbers;
  const ids = courseIds.map((id) => new mongoose.Types.ObjectId(String(id)));
  const rows = await Enrollment.aggregate([
    { $match: { courseId: { $in: ids } } },
    {
      $group: {
        _id: '$courseId',
        total: { $sum: 1 },
        completed: { $sum: { $cond: [{ $ne: ['$completedAt', null] }, 1, 0] } },
        inProgress: { $sum: { $cond: [{ $and: [{ $eq: ['$completedAt', null] }, { $gt: ['$completedLessonCount', 0] }] }, 1, 0] } },
      },
    },
  ]);
  for (const row of rows) {
    numbers.set(String(row._id), { total: row.total, completed: row.completed, inProgress: row.inProgress, notStarted: row.total - row.completed - row.inProgress });
  }
  return numbers;
}

/** { id: count } from a $group by activityId, for these activity ids (only ids with rows). */
async function countPerActivity(model, activityIds, extra = {}) {
  const ids = activityIds.filter((id) => mongoose.isValidObjectId(String(id))).map((id) => new mongoose.Types.ObjectId(String(id)));
  if (ids.length === 0) return new Map();
  const rows = await model.aggregate([{ $match: { activityId: { $in: ids }, ...extra } }, { $group: { _id: '$activityId', count: { $sum: 1 } } }]);
  return new Map(rows.map((row) => [String(row._id), row.count]));
}

/** { activityId: number of trainees who completed it } (only ids with completions). */
const completionCounts = (activityIds) => countPerActivity(ActivityProgress, activityIds, { completedAt: { $ne: null } });

/** { activityId: number of hand-ins } (only ids with hand-ins). */
const submissionCounts = (activityIds) => countPerActivity(Submission, activityIds);

/**
 * The ids of the courses in which this trainee handed in work or took a graded quiz try:
 * "started" for the path editor, even when no activity is complete yet.
 */
async function submittedCourseIds(userId) {
  if (!mongoose.isValidObjectId(String(userId))) return new Set();
  const [handIns, tries] = await Promise.all([Submission.distinct('courseId', { userId }), QuizAttempt.distinct('courseId', { userId })]);
  return new Set([...handIns, ...tries].map(String));
}

/**
 * submittedCourseIds() for many trainees at once: Map userId → Set of course ids, in two queries
 * whatever the number of trainees (security and scalability audit 2026-12-15: the path pages ran two
 * queries per trainee). Trainees with nothing get an empty Set.
 */
async function submittedCourseIdsByUser(userIds) {
  const ids = [...new Set(userIds.map(String))].filter((id) => mongoose.isValidObjectId(id)).map((id) => new mongoose.Types.ObjectId(id));
  const result = new Map(ids.map((id) => [String(id), new Set()]));
  if (ids.length === 0) return result;
  const pipeline = [{ $match: { userId: { $in: ids } } }, { $group: { _id: { userId: '$userId', courseId: '$courseId' } } }];
  const [handIns, tries] = await Promise.all([Submission.aggregate(pipeline), QuizAttempt.aggregate(pipeline)]);
  for (const { _id } of [...handIns, ...tries]) result.get(String(_id.userId))?.add(String(_id.courseId));
  return result;
}

/** true when this user has the course (an enrollment). */
async function hasCourse(userId, courseId) {
  if (!mongoose.isValidObjectId(String(userId)) || !mongoose.isValidObjectId(String(courseId))) return false;
  return Boolean(await Enrollment.exists({ userId, courseId }));
}

module.exports = { assignmentNumbersByCourse, completionCounts, submissionCounts, submittedCourseIds, submittedCourseIdsByUser, hasCourse };
