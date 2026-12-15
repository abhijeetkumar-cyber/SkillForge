/**
 * The trainee dashboard (Phase 7): the backend of client/src/services/learnerHomeService.js.
 *
 *   GET /users/me/learning-home   getMyLearningHome   (trainees only: 403 for staff)
 *
 * It answers four questions in one request, from saved records only (nothing is made up):
 *   What am I learning?  the path summary and the assigned courses
 *   What is next?        "Continue learning": the next unfinished activity of the current course
 *   What is done?        the completed courses, with their certificates
 *   What is due?         deadlines, quizzes to take, work to hand in, work waiting for review or returned
 */

const mongoose = require('mongoose');
const { Activity, Module, ActivityProgress, Submission, Certificate, Enrollment, Course } = require('../models');
const { ROLES, ACTIVITY_TYPES, ACTIVITY_TYPE_LABELS, REVIEWED_TYPES, REVIEW_STATUS } = require('../models/enums');
const { ApiError } = require('../utils/ApiError');
const { pathStateOf } = require('./learningPath.service');
const { activityDueAt } = require('./progress.service');
const { idOf, iso } = require('./presenters');

// The most rows each list sends (the dashboard stays short), and the most timeline events.
const LIST_LIMIT = 6;
const ACTIVITY_LIMIT = 8;

/** Everything the dashboard reads, in a few queries. */
async function loadHome(user, courseIds) {
  const ids = mongoose.trusted({ $in: courseIds });
  const [modules, activities, progressRows, submissions, certificates, enrollments, courses] = await Promise.all([
    Module.find({ courseId: ids }).select('courseId title isFinal order').lean(),
    Activity.find({ courseId: ids }).select('courseId moduleId order type title minutes questions.id dueInDays').sort({ courseId: 1, order: 1 }).lean(),
    ActivityProgress.find({ userId: user._id, completedAt: mongoose.trusted({ $ne: null }) }).lean(),
    Submission.find({ userId: user._id }).sort({ submittedAt: 1 }).lean(),
    Certificate.find({ userId: user._id }).lean(),
    Enrollment.find({ userId: user._id }).lean(),
    Course.find({ _id: ids }).select('title durationMinutes').lean(),
  ]);
  const moduleOf = new Map(modules.map((module) => [String(module._id), module]));
  return {
    moduleOf,
    activitiesOf: (courseId) => activities.filter((activity) => String(activity.courseId) === String(courseId)),
    doneOf: (courseId) =>
      progressRows.filter((row) => String(row.courseId) === String(courseId)).sort((a, b) => a.completedAt - b.completedAt),
    progressRows,
    submissions,
    certificates,
    enrollmentOf: (courseId) => enrollments.find((row) => String(row.courseId) === String(courseId)),
    courseTitle: (courseId) => courses.find((course) => String(course._id) === String(courseId))?.title ?? 'Course',
    activityById: new Map(activities.map((activity) => [String(activity._id), activity])),
  };
}

/** A small activity reference for the lists. */
function activityRef(activity, course, data) {
  return {
    activityId: idOf(activity),
    courseId: course.id,
    courseTitle: course.title,
    title: activity.title,
    type: activity.type,
    typeLabel: ACTIVITY_TYPE_LABELS[activity.type],
    isFinal: Boolean(data.moduleOf.get(String(activity.moduleId))?.isFinal),
  };
}

/** The learning state of one course: the done ids, the next activity and the numbers. */
function courseProgressOf(courseId, data) {
  const activities = data.activitiesOf(courseId);
  const done = new Set(data.doneOf(courseId).map((row) => String(row.activityId)));
  const next = activities.find((activity) => !done.has(String(activity._id))) ?? null;
  return { activities, done, next, doneCount: activities.filter((activity) => done.has(String(activity._id))).length, total: activities.length };
}

/** The trainee's recent activity, newest first (the mock's recentActivityOf). */
function recentActivityOf(pathItems, data) {
  const events = [];
  // Checked activities. Handed-in work is listed by its hand-in and review instead.
  for (const row of data.progressRows) {
    if (row.submissionId) continue;
    const activity = data.activityById.get(String(row.activityId));
    if (!activity) continue;
    events.push({
      id: `done-${row.activityId}`,
      kind: 'completed',
      at: iso(row.completedAt),
      title: activity.title,
      type: activity.type,
      typeLabel: ACTIVITY_TYPE_LABELS[activity.type],
      courseId: idOf(row.courseId),
      courseTitle: data.courseTitle(row.courseId),
      activityId: idOf(row.activityId),
      score: row.score ?? null,
      by: null,
    });
  }
  // Hand-ins and their reviews.
  for (const row of data.submissions) {
    const base = {
      title: row.snapshot?.title || 'Assessment',
      type: row.activityType,
      typeLabel: ACTIVITY_TYPE_LABELS[row.activityType] ?? 'Assessment',
      courseId: idOf(row.courseId),
      courseTitle: data.courseTitle(row.courseId),
      activityId: idOf(row.activityId),
      by: null,
    };
    events.push({ ...base, id: `sent-${row._id}`, kind: 'submitted', at: iso(row.submittedAt), score: null });
    if (row.reviewedAt && row.status !== REVIEW_STATUS.PENDING) {
      events.push({
        ...base,
        id: `review-${row._id}`,
        kind: row.status === REVIEW_STATUS.PASSED ? 'passed' : 'returned',
        at: iso(row.reviewedAt),
        score: row.marks != null && row.maxMarks ? Math.round((row.marks / row.maxMarks) * 100) : null,
      });
    }
  }
  // The courses of the path: when each was assigned, and when it was completed.
  for (const item of pathItems) {
    const base = { title: item.course.title, type: null, typeLabel: 'Course', courseId: item.course.id, courseTitle: item.course.title, activityId: null, score: null };
    if (item.enrollment.assignedAt) events.push({ ...base, id: `assigned-${item.course.id}`, kind: 'assigned', at: item.enrollment.assignedAt, by: item.enrollment.assignedBy?.name ?? null });
    if (item.enrollment.completedAt) events.push({ ...base, id: `course-${item.course.id}`, kind: 'courseCompleted', at: item.enrollment.completedAt, by: null });
  }
  return events
    .filter((event) => event.at)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, ACTIVITY_LIMIT);
}

/**
 * GET /users/me/learning-home
 * 200: { counts, path, continueLearning, deadlines, quizzes, assignments: { toDo, awaitingReview, returned }, completedCourses, recentActivity }
 * 403 FORBIDDEN (staff roles: they use the management workspace)
 */
async function getMyLearningHome(user) {
  if (user.role !== ROLES.EMPLOYEE) throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only trainees have a learning path.' });
  const now = new Date();
  const path = await pathStateOf(user, now);
  const data = await loadHome(user, path.items.map((item) => new mongoose.Types.ObjectId(item.course.id)));
  // The courses the trainee can work on now (current and open), in path order.
  const workable = path.items.filter((item) => item.state === 'current' || item.state === 'open');

  // "Continue learning": the current course and its next activity.
  let continueLearning = null;
  const focus = path.current ?? workable[0] ?? null;
  if (focus) {
    const progress = courseProgressOf(focus.course.id, data);
    const chapter = progress.next ? data.moduleOf.get(String(progress.next.moduleId)) : null;
    const last = data.doneOf(focus.course.id).at(-1);
    const lastActivity = last ? progress.activities.find((activity) => String(activity._id) === String(last.activityId)) : null;
    // The planned time left, only when every item left has a planned time (no guess).
    const left = progress.activities.filter((activity) => !progress.done.has(String(activity._id)));
    const remainingMinutes = left.length > 0 && left.every((activity) => Number.isFinite(activity.minutes)) ? left.reduce((sum, activity) => sum + activity.minutes, 0) : null;
    continueLearning = {
      course: { id: focus.course.id, title: focus.course.title, durationMinutes: focus.course.durationMinutes, trainer: focus.course.trainer },
      next: progress.next
        ? {
            id: idOf(progress.next),
            title: progress.next.title,
            type: progress.next.type,
            typeLabel: ACTIVITY_TYPE_LABELS[progress.next.type],
            minutes: progress.next.minutes,
            chapterTitle: chapter?.title ?? '',
            isFinal: Boolean(chapter?.isFinal),
          }
        : null,
      doneCount: progress.doneCount,
      total: progress.total,
      percent: progress.total === 0 ? 0 : Math.round((progress.doneCount / progress.total) * 100),
      awaitingReview: focus.enrollment.awaitingReview,
      lastPosition: lastActivity ? { title: lastActivity.title, typeLabel: ACTIVITY_TYPE_LABELS[lastActivity.type], at: iso(last.completedAt) } : null,
      remainingMinutes,
      dueDate: focus.enrollment.dueDate,
      isOverdue: focus.enrollment.isOverdue,
    };
  }

  // The newest hand-in of each activity.
  const newestByActivity = new Map();
  for (const row of data.submissions) newestByActivity.set(String(row.activityId), row);

  // Quizzes and assignments of the workable courses that are not done yet, and the deadlines.
  const quizzes = [];
  const toDo = [];
  const deadlines = [];
  for (const item of workable) {
    const course = item.course;
    const progress = courseProgressOf(course.id, data);
    const enrollment = data.enrollmentOf(course.id);
    if (item.enrollment.dueDate) {
      deadlines.push({ id: `course-${course.id}`, kind: 'course', title: course.title, courseId: course.id, activityId: null, dueAt: item.enrollment.dueDate, isOverdue: item.enrollment.isOverdue });
    }
    for (const activity of progress.activities) {
      if (progress.done.has(String(activity._id))) continue;
      const ready = progress.next && String(progress.next._id) === String(activity._id);
      const before = progress.activities.filter((candidate) => candidate.order < activity.order && !progress.done.has(String(candidate._id))).length;
      const dueAt = iso(activityDueAt(activity, enrollment));
      if (activity.type === ACTIVITY_TYPES.QUIZ) quizzes.push({ ...activityRef(activity, course, data), ready: Boolean(ready), opensAfter: before, questionCount: activity.questions?.length ?? 0, dueAt });
      if (REVIEWED_TYPES.includes(activity.type) && newestByActivity.get(String(activity._id))?.status !== REVIEW_STATUS.RETURNED) {
        // Returned work is listed under "Returned", not here.
        toDo.push({ ...activityRef(activity, course, data), ready: Boolean(ready), opensAfter: before, dueAt });
      }
      if (dueAt) {
        deadlines.push({ id: `activity-${activity._id}`, kind: activity.type, title: activity.title, courseId: course.id, activityId: idOf(activity), courseTitle: course.title, dueAt, isOverdue: new Date(dueAt) < now });
      }
    }
  }

  // Handed-in work: waiting for the trainer, and returned for changes.
  const reviewRow = (row) => ({
    id: idOf(row),
    activityId: idOf(row.activityId),
    courseId: idOf(row.courseId),
    courseTitle: data.courseTitle(row.courseId),
    title: row.snapshot?.title || 'Assessment',
    typeLabel: ACTIVITY_TYPE_LABELS[row.activityType] ?? 'Assessment',
    attempt: row.attempt,
    submittedAt: iso(row.submittedAt),
    reviewedAt: iso(row.reviewedAt),
    feedback: row.feedback,
    marks: row.marks,
    maxMarks: row.maxMarks,
  });
  const newest = [...newestByActivity.values()].sort((a, b) => b.submittedAt - a.submittedAt);
  const awaitingReview = newest.filter((row) => row.status === REVIEW_STATUS.PENDING).map(reviewRow);
  const returned = newest.filter((row) => row.status === REVIEW_STATUS.RETURNED).map(reviewRow);

  // The completed courses, newest first, with their certificate.
  const completedCourses = path.items
    .filter((item) => item.state === 'completed')
    .map((item) => {
      const certificate = data.certificates.find((row) => String(row.enrollmentId) === item.enrollment.id);
      return {
        courseId: item.course.id,
        title: item.course.title,
        completedAt: item.enrollment.completedAt ?? null,
        score: item.enrollment.quizScore ?? null,
        certificate: certificate ? { id: idOf(certificate), issuedAt: iso(certificate.issuedAt), expiresAt: iso(certificate.expiresAt) } : null,
      };
    })
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));

  return {
    counts: {
      enrolled: path.total,
      inProgress: path.items.filter((item) => item.state !== 'completed' && item.enrollment.progressPercent > 0).length,
      completed: path.completedCount,
      pendingAssignments: toDo.length,
      upcomingAssessments: quizzes.length,
      awaitingReview: awaitingReview.length,
    },
    path: {
      name: path.name,
      description: path.description,
      goals: path.goals,
      completedCount: path.completedCount,
      total: path.total,
      percent: path.total === 0 ? 0 : Math.round((path.completedCount / path.total) * 100),
      items: path.items.map((item) => ({
        position: item.position,
        state: item.state,
        lockedBy: item.lockedBy,
        course: { id: item.course.id, title: item.course.title, durationMinutes: item.course.durationMinutes, categoryLabel: item.course.categoryLabel },
        progressPercent: item.enrollment.progressPercent,
        dueDate: item.enrollment.dueDate,
        isOverdue: item.enrollment.isOverdue,
        isDueSoon: item.enrollment.isDueSoon,
        awaitingReview: item.enrollment.awaitingReview,
        priority: item.priority,
      })),
    },
    continueLearning,
    deadlines: deadlines.sort((a, b) => a.dueAt.localeCompare(b.dueAt)).slice(0, LIST_LIMIT),
    quizzes: quizzes.sort((a, b) => Number(b.ready) - Number(a.ready)).slice(0, LIST_LIMIT),
    assignments: {
      toDo: toDo.sort((a, b) => Number(b.ready) - Number(a.ready)).slice(0, LIST_LIMIT),
      awaitingReview: awaitingReview.slice(0, LIST_LIMIT),
      returned: returned.slice(0, LIST_LIMIT),
    },
    completedCourses,
    recentActivity: recentActivityOf(path.items, data),
  };
}

module.exports = { getMyLearningHome };
