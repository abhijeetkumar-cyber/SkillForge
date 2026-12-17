// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';
// The error every service throws (the demo reset in a production build).
import { ApiError } from '@/services/apiError';

/*
 * Course learning through the API (Phase 9; backend Phase 7, courseLearning.service.js):
 *
 *   GET  /api/courses/:courseId/learning          getCourseLearning(courseId)        → the learning state
 *   POST /api/activities/:activityId/open         openActivity(activityId)
 *        → { status, startedAt, position, chapter, attempts, lastAttempt, videoOpened, watchedSeconds, rules, activity, submission }
 *   POST /api/activities/:activityId/video-opened markVideoOpened(activityId)         → { videoOpened: true }
 *   POST /api/activities/:activityId/progress     sendVideoProgress(activityId, { paused })
 *        → { watchedSeconds, neededSeconds, durationSeconds }
 *   POST /api/activities/:activityId/complete     completeActivity(activityId, evidence)
 *        → { passed, score, results, submission, xpAwarded, learning, newAchievements, stageUp, courseCompleted }
 *   POST /api/courses/:courseId/progress/reset    resetCourseProgress(courseId)      → the learning state (development builds only)
 *
 * The rule that matters: the interface never gives credit. Credit comes from completeActivity(): the
 * server checks the evidence (reading time on its own clock, watch time from its own heartbeat count,
 * quiz answers against a key the browser never gets, and real written work).
 *
 * Videos:
 * - A YouTube or Vimeo link (or another video link): the page calls markVideoOpened() when the trainee
 *   starts it. The server needs that call and its own clock.
 * - An uploaded video file: while the video plays, the page sends a heartbeat (sendVideoProgress) about
 *   every rules.videoBeatSeconds seconds, and one with { paused: true } when it pauses or ends. The server
 *   counts the watch time from the beats (never more than rules.videoBeatMaxSeconds for one beat).
 *
 * Errors: 403 NOT_ENROLLED, COURSE_LOCKED, COURSE_COMPLETED; 404 COURSE_NOT_FOUND, ACTIVITY_NOT_FOUND;
 * 409 ACTIVITY_LOCKED, ALREADY_COMPLETED, NOT_STARTED, NO_ATTEMPTS_LEFT, PROGRESS_CHANGED;
 * 422 the evidence is not enough (READING_TOO_SHORT, VIDEO_NOT_WATCHED, QUIZ_INCOMPLETE, ANSWER_TOO_SHORT ...).
 */

/** The address of one activity's learner actions. */
function activityPath(activityId) {
  return `/activities/${encodeURIComponent(activityId)}`;
}

/**
 * GET /api/courses/:courseId/learning
 * 200: the learning state (course, chapters with activity statuses, progress, achievements).
 * 403: NOT_ENROLLED, COURSE_LOCKED   404: COURSE_NOT_FOUND
 */
export function getCourseLearning(courseId) {
  return api.get(`/courses/${encodeURIComponent(courseId)}/learning`);
}

/**
 * POST /api/activities/:activityId/open: start (or review) an activity.
 * The server saves the start time and sends the activity body. Quiz questions come without their answers.
 * A completed course opens for review: reviewOnly is true, no timer starts and nothing new is saved.
 * 200: { status, reviewOnly, startedAt, position, chapter, attempts, lastAttempt, videoOpened, watchedSeconds, rules, activity, submission }
 * 403: NOT_ENROLLED, COURSE_LOCKED   409: ACTIVITY_LOCKED
 */
export function openActivity(activityId) {
  return api.post(`${activityPath(activityId)}/open`);
}

/**
 * POST /api/activities/:activityId/complete  Body: the evidence, flat (no wrapper object):
 *   lesson:                { reachedEnd: true }
 *   video link:            {}
 *   uploaded video:        {} (the server's heartbeat count is the evidence; a watchedSeconds field is ignored)
 *   quiz:                  { answers: { q1: 0, q2: 3, q3: 'A short answer ...' } }
 *   assignment, practical: { text, link, fileId } in the formats the activity allows (at least one)
 * 200: { passed, score, results, submission, xpAwarded, learning, newAchievements, stageUp, courseCompleted }
 *      (a failed quiz: passed false, attempts, no credit)
 */
export function completeActivity(activityId, evidence = {}) {
  return api.post(`${activityPath(activityId)}/complete`, evidence ?? {});
}

/**
 * POST /api/activities/:activityId/video-opened: the trainee started the video LINK (pressed play on the
 * embedded player, or opened the link). The completion check needs it.
 * 200: { videoOpened: true }   403: NOT_ENROLLED, COURSE_COMPLETED   409: ACTIVITY_LOCKED   422: NO_VIDEO_LINK
 */
export function markVideoOpened(activityId) {
  return api.post(`${activityPath(activityId)}/video-opened`);
}

/**
 * POST /api/activities/:activityId/progress  Body: {} while the video plays, { paused: true } when it stops.
 * A heartbeat of an uploaded video. Each beat adds the time since the previous beat (at most
 * rules.videoBeatMaxSeconds); a paused beat stops the server's clock until the next beat.
 * 200: { watchedSeconds, neededSeconds, durationSeconds }
 * 403: NOT_ENROLLED, COURSE_LOCKED, COURSE_COMPLETED   409: ACTIVITY_LOCKED, NOT_STARTED   422: NO_VIDEO_FILE
 */
export function sendVideoProgress(activityId, { paused = false } = {}) {
  // Send "paused" only when it is true: a plain beat has an empty body.
  return api.post(`${activityPath(activityId)}/progress`, paused ? { paused: true } : {});
}

/**
 * POST /api/courses/:courseId/progress/reset: demo only, back to no progress for this course.
 * It exists only in development builds (import.meta.env.DEV); the production API has no such route.
 * 200: the learning state   403: NOT_ENROLLED   404: NOT_FOUND (production)
 */
export async function resetCourseProgress(courseId) {
  // Vite sets import.meta.env.DEV to true for "npm run dev" and false for "npm run build".
  if (!import.meta.env.DEV) throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'This action does not exist.' });
  return api.post(`/courses/${encodeURIComponent(courseId)}/progress/reset`);
}
