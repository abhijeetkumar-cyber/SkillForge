// The activity kinds and the kinds that are assessments.
import { ACTIVITY_TYPES, ACTIVITY_TYPE_LABELS, REVIEWED_TYPES } from '@/constants/learning';
// The review states of handed-in work.
import { REVIEW_STATUS } from '@/constants/courses';
// The role values.
import { ROLES } from '@/constants/roles';
// The chapters (for the "Final assessment" chapter), the courses, the certificates and the hand-ins.
import { courseChapters } from '@/data/courseActivities';
import { courses } from '@/data/courses';
import { certificates } from '@/data/certificates';
import { submissions } from '@/data/submissions';
// wait() imitates network time.
import { wait } from '@/lib/wait';
// The error every service throws.
import { ApiError } from '@/services/apiError';
// The logged-in user of this "request", or a 401 error.
import { requireRequestUser } from '@/services/mockSession';
// The saved progress: the activities of a course, the completed rows (of a course and of every course), and the enrollment row.
import { activitiesOf, allCompletionsOf, completionsOf, findEnrollment } from '@/services/activityProgressStore';
// The trainee's learning path: course order, states and locks.
import { buildPathState } from '@/services/trainingPathService';
// The deadline of an assessment.
import { activityDueAt } from '@/services/submissionService';

/*
 * Mock GET /api/users/me/learning-home: the trainee dashboard in one request.
 * It answers four questions without extra clicks:
 *   What am I learning?  the path summary and the assigned courses
 *   What is next?        "Continue learning": the next unfinished activity of the current course
 *   What is done?        the completed courses
 *   What is due?         deadlines, quizzes to take, assignments to hand in, work waiting for review or returned
 * Only trainees have a learning path (403 for other roles: they use the management workspace).
 */

// The most rows each list sends (the dashboard stays short).
const LIST_LIMIT = 6;
// The most events of the "recent activity" timeline.
const ACTIVITY_LIMIT = 8;

/** true when the chapter of an activity is the course's "Final assessment". */
function isFinalActivity(activity) {
  return Boolean(courseChapters.find((chapter) => chapter.id === activity.chapterId)?.isFinal);
}

/** The newest hand-in of a person for an activity, or undefined. */
function latestSubmission(userId, activityId) {
  return submissions.filter((row) => row.userId === userId && row.activityId === activityId).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
}

/** A small activity reference for the lists. */
function activityRef(activity, course) {
  return {
    activityId: activity.id,
    courseId: course.id,
    courseTitle: course.title,
    title: activity.title,
    type: activity.type,
    typeLabel: ACTIVITY_TYPE_LABELS[activity.type],
    isFinal: isFinalActivity(activity),
  };
}

/** The learning state of one course for a person: the done ids, the next activity and the numbers. */
function courseProgressOf(userId, courseId) {
  const activities = activitiesOf(courseId);
  const done = new Set(completionsOf(userId, courseId).map((row) => row.activityId));
  const next = activities.find((activity) => !done.has(activity.id)) ?? null;
  return { activities, done, next, doneCount: activities.filter((activity) => done.has(activity.id)).length, total: activities.length };
}

/**
 * The trainee's recent activity, newest first, from saved records only (nothing is made up):
 *   completed:       a lesson, video, reading or quiz the service checked and saved (activity completions)
 *   submitted:       work handed in (assignment, practical task, short-answer quiz)
 *   passed/returned: the trainer's review of handed-in work
 *   courseCompleted: a course of the path completed
 *   assigned:        a course added to the trainee's path (with who assigned it)
 * Each event: { id, kind, at, title, typeLabel, courseId, courseTitle, activityId, score, by }.
 */
function recentActivityOf(user, pathItems) {
  const events = [];
  const titleOf = (courseId) => courses.find((course) => course.id === courseId)?.title ?? 'Course';
  // Checked activities. Handed-in work is listed by its hand-in and review instead (submissionId).
  for (const row of allCompletionsOf(user.id)) {
    if (row.submissionId) continue;
    const activity = activitiesOf(row.courseId).find((candidate) => candidate.id === row.activityId);
    if (!activity) continue;
    events.push({
      id: `done-${row.activityId}`,
      kind: 'completed',
      at: row.completedAt,
      title: activity.title,
      type: activity.type,
      typeLabel: ACTIVITY_TYPE_LABELS[activity.type],
      courseId: row.courseId,
      courseTitle: titleOf(row.courseId),
      activityId: row.activityId,
      score: row.score ?? null,
      by: null,
    });
  }
  // Hand-ins and their reviews.
  for (const row of submissions.filter((candidate) => candidate.userId === user.id)) {
    const base = { title: row.snapshot?.title ?? 'Assessment', type: row.activityType, typeLabel: ACTIVITY_TYPE_LABELS[row.activityType] ?? 'Assessment', courseId: row.courseId, courseTitle: titleOf(row.courseId), activityId: row.activityId, by: null };
    events.push({ ...base, id: `sent-${row.id}`, kind: 'submitted', at: row.submittedAt, score: null });
    if (row.reviewedAt && row.status !== REVIEW_STATUS.PENDING) {
      events.push({ ...base, id: `review-${row.id}`, kind: row.status === REVIEW_STATUS.PASSED ? 'passed' : 'returned', at: row.reviewedAt, score: row.marks != null && row.maxMarks ? Math.round((row.marks / row.maxMarks) * 100) : null });
    }
  }
  // The courses of the path: when each was assigned, and when it was completed.
  for (const item of pathItems) {
    const base = { title: item.course.title, type: null, typeLabel: 'Course', courseId: item.course.id, courseTitle: item.course.title, activityId: null, score: null };
    if (item.enrollment.assignedAt) events.push({ ...base, id: `assigned-${item.course.id}`, kind: 'assigned', at: item.enrollment.assignedAt, by: item.enrollment.assignedBy?.name ?? null });
    if (item.enrollment.completedAt) events.push({ ...base, id: `course-${item.course.id}`, kind: 'courseCompleted', at: item.enrollment.completedAt, by: null });
  }
  // Newest first; only events with a date.
  return events.filter((event) => event.at).sort((a, b) => b.at.localeCompare(a.at)).slice(0, ACTIVITY_LIMIT);
}

/**
 * GET /api/users/me/learning-home
 * 200: { path, counts, continueLearning, deadlines, quizzes, assignments: { toDo, awaitingReview, returned }, completedCourses, recentActivity }
 *   counts: { enrolled, inProgress, completed, pendingAssignments, upcomingAssessments, awaitingReview } (whole numbers, not cut to the list limit)
 *   continueLearning also has: lastPosition (the last checked item of the course, or null) and remainingMinutes
 *   (the planned minutes of the items not done, or null when an item has no planned time)
 * 403: FORBIDDEN (staff roles)
 */
export async function getMyLearningHome() {
  const user = requireRequestUser();
  await wait(400);
  if (user.role !== ROLES.EMPLOYEE) throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only trainees have a learning path.' });
  const now = new Date();
  const path = buildPathState(user, now);

  // The courses the trainee can work on now (current and open), in path order.
  const workable = path.items.filter((item) => item.state === 'current' || item.state === 'open');

  // "Continue learning": the current course and its next activity.
  let continueLearning = null;
  const focus = path.current ?? workable[0] ?? null;
  if (focus) {
    const progress = courseProgressOf(user.id, focus.course.id);
    const chapter = progress.next ? courseChapters.find((row) => row.id === progress.next.chapterId) : null;
    // Where the trainee stopped: the newest checked item of this course.
    const last = completionsOf(user.id, focus.course.id).at(-1);
    const lastActivity = last ? progress.activities.find((activity) => activity.id === last.activityId) : null;
    // The planned time left, only when every item left has a planned time (no guess).
    const left = progress.activities.filter((activity) => !progress.done.has(activity.id));
    const remainingMinutes = left.length > 0 && left.every((activity) => Number.isFinite(activity.minutes)) ? left.reduce((sum, activity) => sum + activity.minutes, 0) : null;
    continueLearning = {
      course: { id: focus.course.id, title: focus.course.title, durationMinutes: focus.course.durationMinutes, trainer: focus.course.trainer },
      // The next activity, or null when everything is handed in and waits for the trainer.
      next: progress.next
        ? { id: progress.next.id, title: progress.next.title, type: progress.next.type, typeLabel: ACTIVITY_TYPE_LABELS[progress.next.type], minutes: progress.next.minutes, chapterTitle: chapter?.title ?? '', isFinal: Boolean(chapter?.isFinal) }
        : null,
      doneCount: progress.doneCount,
      total: progress.total,
      percent: progress.total === 0 ? 0 : Math.round((progress.doneCount / progress.total) * 100),
      awaitingReview: focus.enrollment.awaitingReview,
      lastPosition: lastActivity ? { title: lastActivity.title, typeLabel: ACTIVITY_TYPE_LABELS[lastActivity.type], at: last.completedAt } : null,
      remainingMinutes,
      dueDate: focus.enrollment.dueDate,
      isOverdue: focus.enrollment.isOverdue,
    };
  }

  // Quizzes and assignments of the workable courses that are not done yet.
  const quizzes = [];
  const toDo = [];
  const deadlines = [];
  for (const item of workable) {
    const course = courses.find((candidate) => candidate.id === item.course.id);
    const progress = courseProgressOf(user.id, course.id);
    const enrollment = findEnrollment(user.id, course.id);
    // The course due date.
    if (item.enrollment.dueDate) {
      deadlines.push({ id: `course-${course.id}`, kind: 'course', title: course.title, courseId: course.id, activityId: null, dueAt: item.enrollment.dueDate, isOverdue: item.enrollment.isOverdue });
    }
    for (const activity of progress.activities) {
      if (progress.done.has(activity.id)) continue;
      // Ready: it is the next activity of the course. Otherwise it opens after the activities before it.
      const ready = progress.next?.id === activity.id;
      const before = progress.activities.filter((candidate) => candidate.order < activity.order && !progress.done.has(candidate.id)).length;
      const dueAt = activityDueAt(activity, enrollment);
      if (activity.type === ACTIVITY_TYPES.QUIZ) quizzes.push({ ...activityRef(activity, course), ready, opensAfter: before, questionCount: activity.questions?.length ?? 0, dueAt });
      if (REVIEWED_TYPES.includes(activity.type)) {
        // Returned work is listed under "Returned", not here.
        const last = latestSubmission(user.id, activity.id);
        if (last?.status !== REVIEW_STATUS.RETURNED) toDo.push({ ...activityRef(activity, course), ready, opensAfter: before, dueAt });
      }
      if (dueAt) deadlines.push({ id: `activity-${activity.id}`, kind: activity.type, title: activity.title, courseId: course.id, activityId: activity.id, courseTitle: course.title, dueAt, isOverdue: new Date(dueAt) < now });
    }
  }

  // Handed-in work: waiting for the trainer, and returned for changes (the newest hand-in of each activity).
  const newestByActivity = new Map();
  for (const row of submissions.filter((candidate) => candidate.userId === user.id).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))) newestByActivity.set(row.activityId, row);
  const reviewRow = (row) => {
    const course = courses.find((candidate) => candidate.id === row.courseId);
    return {
      id: row.id,
      activityId: row.activityId,
      courseId: row.courseId,
      courseTitle: course?.title ?? 'Course',
      title: row.snapshot?.title ?? 'Assessment',
      typeLabel: ACTIVITY_TYPE_LABELS[row.activityType] ?? 'Assessment',
      attempt: row.attempt,
      submittedAt: row.submittedAt,
      reviewedAt: row.reviewedAt,
      feedback: row.feedback,
      marks: row.marks,
      maxMarks: row.maxMarks,
    };
  };
  const newest = [...newestByActivity.values()].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  const awaitingReview = newest.filter((row) => row.status === REVIEW_STATUS.PENDING).map(reviewRow);
  const returned = newest.filter((row) => row.status === REVIEW_STATUS.RETURNED).map(reviewRow);

  // The completed courses, newest first, with their certificate.
  const completedCourses = path.items
    .filter((item) => item.state === 'completed')
    .map((item) => {
      const certificate = certificates.find((row) => row.enrollmentId === item.enrollment.id);
      return {
        courseId: item.course.id,
        title: item.course.title,
        completedAt: item.enrollment.completedAt ?? null,
        score: item.enrollment.quizScore ?? null,
        certificate: certificate ? { id: certificate.id, issuedAt: certificate.issuedAt, expiresAt: certificate.expiresAt } : null,
      };
    })
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));

  return {
    // The overview numbers (whole counts).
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
      // Every course of the path, in order: what the trainee is learning.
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
    // Nearest first.
    deadlines: deadlines.sort((a, b) => a.dueAt.localeCompare(b.dueAt)).slice(0, LIST_LIMIT),
    // Ready ones first, then path order.
    quizzes: quizzes.sort((a, b) => Number(b.ready) - Number(a.ready)).slice(0, LIST_LIMIT),
    assignments: {
      toDo: toDo.sort((a, b) => Number(b.ready) - Number(a.ready)).slice(0, LIST_LIMIT),
      awaitingReview: awaitingReview.slice(0, LIST_LIMIT),
      returned: returned.slice(0, LIST_LIMIT),
    },
    completedCourses,
    recentActivity: recentActivityOf(user, path.items),
  };
}
