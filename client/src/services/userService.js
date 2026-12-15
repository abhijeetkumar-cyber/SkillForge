// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/**
 * Trainer and manager pickers, and the trainer of a trainee (Phase 9: the real API; backend Phase 3).
 * The people list with progress is supervisionService / profileService.
 */

/**
 * GET /api/users?role=trainer
 * 200: { items: [{ id, name, jobTitle, department, traineeCount }], total }  active trainers, A to Z
 * 403: FORBIDDEN (trainers and trainees)
 */
export async function listTrainers() {
  return api.get('/users', { query: { role: 'trainer' } });
}

/**
 * GET /api/users?role=manager
 * 200: { items: [{ id, name, jobTitle, department }], total }  active managers, A to Z
 * 403: FORBIDDEN (not an admin)
 */
export async function listManagers() {
  return api.get('/users', { query: { role: 'manager' } });
}

/**
 * PATCH /api/users/:userId/trainer
 * Body: { trainerId, instruction }  (instruction: an optional note for the trainer, 500 characters or fewer)
 * 200:  { id, trainer: { id, name }, instruction, assignedAt, previousTrainer: { id, name } | null }
 * 403:  FORBIDDEN (not the trainee's manager or an admin)   404: USER_NOT_FOUND
 * 422:  VALIDATION_ERROR, field "trainerId" or "instruction"
 * A new trainer and the trainee each get an email.
 */
export async function assignTrainer(userId, trainerId, instruction = '') {
  return api.patch(`/users/${encodeURIComponent(userId)}/trainer`, { trainerId, instruction });
}
