// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/*
 * Locked assessments and "one more attempt" through the API (Phase 9; backend Phase 7, attempts.service.js):
 *
 *   GET  /api/users/:userId/locked-assessments                 listLockedAssessments(userId)
 *   POST /api/users/:userId/assessments/:activityId/attempts   grantExtraAttempt(userId, activityId, note)
 *
 * A trainee who used every try of an assessment and did not pass it cannot go on with the course.
 * Staff give one more try. Who: an admin, the trainee's manager or trainer, or the trainer of the course
 * (the server checks it).
 */

/**
 * GET /api/users/:userId/locked-assessments
 * 200: { items: [{ activity: { id, title, type, typeLabel }, course: { id, title }, used, max, extra, canGrant }] }
 * 403: FORBIDDEN (trainees)   404: USER_NOT_FOUND
 */
export function listLockedAssessments(userId) {
  return api.get(`/users/${encodeURIComponent(userId)}/locked-assessments`);
}

/**
 * POST /api/users/:userId/assessments/:activityId/attempts
 * Body: { note }   (optional, 300 characters or fewer)
 * 201: { activityId, max, left, grantedBy }
 * 403: FORBIDDEN   404: USER_NOT_FOUND, ACTIVITY_NOT_FOUND   409: ATTEMPTS_LEFT   422: VALIDATION_ERROR (field "note")
 */
export function grantExtraAttempt(userId, activityId, note = '') {
  return api.post(`/users/${encodeURIComponent(userId)}/assessments/${encodeURIComponent(activityId)}/attempts`, { note: note ?? '' });
}
