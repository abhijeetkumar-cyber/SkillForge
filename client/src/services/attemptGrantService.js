// The review statuses (a hand-in that waits for review is not "stuck").
import { REVIEW_STATUS } from '@/constants/courses';
// The assessment types.
import { ACTIVITY_TYPE_LABELS, ASSESSMENT_TYPES } from '@/constants/learning';
// The role values.
import { ROLES } from '@/constants/roles';
// The tables.
import { attemptGrants, saveAttemptGrants } from '@/data/attemptGrants';
import { courseActivities } from '@/data/courseActivities';
import { courses } from '@/data/courses';
import { enrollments } from '@/data/enrollments';
import { submissions } from '@/data/submissions';
import { users } from '@/data/users';
// Fake network time.
import { wait } from '@/lib/wait';
// The role rules.
import { canAssignCourse, findVisibleUser, requireRole } from '@/services/accessRules';
// The saved completions of a person.
import { allCompletionsOf } from '@/services/activityProgressStore';
// The error every service throws.
import { ApiError } from '@/services/apiError';
// The attempt rules of an assessment (used, max, left).
import { attemptInfo } from '@/services/courseLearningService';
// The logged-in user of this request.
import { requireRequestUser } from '@/services/mockSession';

/*
 * Mock of the extra-attempt API (Phase 2: Express + Prisma):
 *   GET  /api/users/:userId/locked-assessments                 listLockedAssessments(userId)
 *   POST /api/users/:userId/assessments/:activityId/attempts   grantExtraAttempt(userId, activityId, note)
 * A trainee who used every try of an assessment and did not pass it cannot go on with the course.
 * Staff give one more try. Who: an admin, the trainee's manager or trainer, or the trainer of the course.
 */

// Fake network time, in milliseconds.
const LATENCY_MS = 300;

/** true when the viewer may give this trainee another try in this course. */
function canGrant(viewer, trainee, course) {
  return canAssignCourse(viewer, trainee) || (viewer.role === ROLES.TRAINER && course?.trainerId === viewer.id);
}

/** The assessments of a trainee's open courses with no tries left, not completed, and no hand-in waiting for review. */
function lockedOf(trainee) {
  // Completed activities of the person.
  const done = new Set(allCompletionsOf(trainee.id).map((row) => row.activityId));
  // The courses the trainee has and has not finished.
  const open = new Set(enrollments.filter((row) => row.userId === trainee.id && !row.completedAt).map((row) => row.courseId));
  return courseActivities
    .filter((activity) => open.has(activity.courseId) && ASSESSMENT_TYPES.includes(activity.type) && !done.has(activity.id))
    .filter((activity) => !submissions.some((row) => row.userId === trainee.id && row.activityId === activity.id && row.status === REVIEW_STATUS.PENDING))
    .map((activity) => ({ activity, info: attemptInfo(trainee.id, activity) }))
    .filter(({ info }) => info && !info.canAttempt);
}

/**
 * GET /api/users/:userId/locked-assessments
 * 200: { items: [{ activity: { id, title, type, typeLabel }, course: { id, title }, used, max, extra, canGrant }] }
 * 403: FORBIDDEN (trainees)   404: USER_NOT_FOUND
 */
export async function listLockedAssessments(userId) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only staff can see locked assessments.');
  const trainee = findVisibleUser(viewer, userId);
  const items = lockedOf(trainee).map(({ activity, info }) => {
    const course = courses.find((candidate) => candidate.id === activity.courseId);
    return {
      activity: { id: activity.id, title: activity.title, type: activity.type, typeLabel: ACTIVITY_TYPE_LABELS[activity.type] ?? activity.type },
      course: course ? { id: course.id, title: course.title } : null,
      used: info.used,
      max: info.max,
      extra: info.extra,
      canGrant: canGrant(viewer, trainee, course),
    };
  });
  return { items };
}

/**
 * POST /api/users/:userId/assessments/:activityId/attempts
 * Body: { note }   (optional, 300 characters or fewer)
 * 201: { activityId, max, left: 1 }
 * 403: FORBIDDEN (not allowed for this trainee or course)   404: USER_NOT_FOUND, ACTIVITY_NOT_FOUND
 * 409: ATTEMPTS_LEFT (the trainee still has a try, or the assessment has no limit)
 */
export async function grantExtraAttempt(userId, activityId, note = '') {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only staff can give another attempt.');
  const trainee = findVisibleUser(viewer, userId);
  const activity = courseActivities.find((candidate) => candidate.id === activityId);
  if (!activity || !ASSESSMENT_TYPES.includes(activity.type)) {
    throw new ApiError({ status: 404, code: 'ACTIVITY_NOT_FOUND', message: 'This assessment does not exist.' });
  }
  const course = courses.find((candidate) => candidate.id === activity.courseId);
  if (!canGrant(viewer, trainee, course)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only an admin, the trainee’s manager or trainer, or the trainer of the course can give another attempt.' });
  }
  // Only when the trainee is really stuck: a try left (or no limit) needs nothing.
  if (!lockedOf(trainee).some((item) => item.activity.id === activity.id)) {
    throw new ApiError({ status: 409, code: 'ATTEMPTS_LEFT', message: `${trainee.name} can still try this assessment.` });
  }
  const text = String(note ?? '').trim();
  if (text.length > 300) throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Use 300 characters or fewer.', field: 'note' });
  attemptGrants.push({ id: `atg_${crypto.randomUUID()}`, userId: trainee.id, activityId: activity.id, grantedById: viewer.id, grantedAt: new Date().toISOString(), note: text });
  saveAttemptGrants();
  const info = attemptInfo(trainee.id, activity);
  return { activityId: activity.id, max: info.max, left: info.left, grantedBy: users.find((person) => person.id === viewer.id)?.name ?? null };
}
