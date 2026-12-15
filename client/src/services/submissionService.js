// The review states (the default filter of the list).
import { REVIEW_STATUS } from '@/constants/courses';
// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/*
 * Submissions and reviews through the API (Phase 9; backend Phase 7, submission.service.js):
 *
 *   GET  /api/submissions?status=&courseId=&traineeId=   listSubmissions(filters)
 *   GET  /api/submissions/:id                            getSubmission(id)
 *   POST /api/submissions/:id/review                     reviewSubmission(id, { decision, marks, feedback })
 *
 * A trainee hands in an assignment, a practical task, or a quiz with short answers through
 * courseLearningService.completeActivity (the server saves the submission). The work counts as done
 * for the order of the course at once. The course is completed only when every piece of work passed.
 * A returned piece becomes the trainee's current activity again.
 *
 * Who reviews: the trainer of the course, the trainee's own trainer, or an admin.
 * Who reviews: the trainer of the course, the trainee's trainer, the trainee's manager, or an admin.
 * Who sees: the reviewers and the trainee.
 * The server checks each record.
 */

/**
 * GET /api/submissions?status=pending|passed|returned|all&courseId=&traineeId=
 * Trainer: work in their courses and from their trainees. Manager: their team. Admin: all.
 * 200: { items: [submission], summary: { pending, passed, returned } }
 * 403: FORBIDDEN (trainees)
 */
export function listSubmissions({ status = REVIEW_STATUS.PENDING, courseId = '', traineeId = '' } = {}) {
  return api.get('/submissions', { query: { status, courseId, traineeId } });
}

/**
 * GET /api/submissions/:id
 * 200: { submission (with text, link, file, answers with the questions), trainee, activity (prompt, checklist,
 *        pass mark), earlierAttempts, permissions: { canReview } }
 * 404: SUBMISSION_NOT_FOUND (also when the viewer may not see it)
 */
export function getSubmission(id) {
  return api.get(`/submissions/${encodeURIComponent(id)}`);
}

/**
 * POST /api/submissions/:id/review  Body: { decision: passed | returned, marks, feedback }
 * passed:   the marks must reach the pass mark. returned: feedback is required (10 characters or more).
 * 200: the submission (getSubmission shape)
 * 403: FORBIDDEN (not a reviewer)   404: SUBMISSION_NOT_FOUND   409: ALREADY_REVIEWED
 * 422: VALIDATION_ERROR, BELOW_PASS_MARK (field "marks" or "feedback")
 */
export function reviewSubmission(id, { decision, marks, feedback = '' } = {}) {
  // Only the three fields of the form: the server refuses unknown fields.
  return api.post(`/submissions/${encodeURIComponent(id)}/review`, { decision, marks, feedback });
}
