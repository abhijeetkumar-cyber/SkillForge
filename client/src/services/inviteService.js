// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/**
 * The invitations of the workspace (Phase 9: the real API; backend Phase 2).
 *
 * Admins invite every role. A manager invites trainees and trainers into their own team (decision D14):
 * the server sets the manager to them, whatever the form sends. A manager sees only the invites they sent.
 * The API emails each link (Brevo). It stores only a hash of the token, so `invitePath` exists only in the
 * answers of create, bulk and resend; lists send `invitePath: null` (C2).
 * The person opens /invite/<token>; authService.getInvite() and acceptInvite() take it from there.
 *
 * The staff invite: { id, name, email, role, jobTitle, department, manager, trainer, invitedBy, status,
 * invitePath, createdAt, expiresAt, acceptedAt, resentAt, resendCount, emailStatus, permissions }.
 */

/**
 * GET /api/invites
 * 200: { items: [invite], total }  newest first     403: FORBIDDEN (not an admin or a manager)
 */
export async function listInvites() {
  return api.get('/invites');
}

/**
 * GET /api/invites/options
 * 200: { departments, managers, trainers }, each [{ id, name }]  (a manager gets only themselves in managers)
 */
export async function getInviteOptions() {
  return api.get('/invites/options');
}

/**
 * POST /api/invites
 * Body: { name, email, role, departmentId, jobTitle, managerId, trainerId }
 * 201:  invite (with its one-time invitePath and emailStatus)
 * 409:  USER_EXISTS, INVITE_EXISTS (field "email")     422: VALIDATION_ERROR with the field
 */
export async function createInvite(input) {
  return api.post('/invites', withoutEmptyIds(input));
}

/**
 * POST /api/invites/bulk
 * Body: { people: [{ name, email }], role, departmentId, jobTitle, managerId, trainerId }
 * 201:  { created: [invite], failed: [{ name, email, message }] }  (each person is checked alone)
 */
export async function createInvites(input) {
  return api.post('/invites/bulk', withoutEmptyIds(input));
}

/**
 * POST /api/invites/:id/resend
 * A new link (the old one stops working), a new expiry date and the email again.
 * 200: invite (with the new invitePath)     404: INVITE_NOT_FOUND     409: INVITE_ALREADY_USED, USER_EXISTS
 */
export async function resendInvite(id) {
  return api.post(`/invites/${encodeURIComponent(id)}/resend`);
}

/**
 * DELETE /api/invites/:id
 * 204: the invite is revoked; its link stops working at once. Resolves with { id } for the page.
 * 404: INVITE_NOT_FOUND     409: INVITE_ALREADY_USED (the account exists; deactivate it instead)
 */
export async function revokeInvite(id) {
  await api.delete(`/invites/${encodeURIComponent(id)}`);
  return { id };
}

/** The forms send '' for "no manager" or "no trainer"; the API wants the field left out (or null). */
function withoutEmptyIds(input) {
  const body = { ...input };
  for (const key of ['managerId', 'trainerId']) {
    if (body[key] === '' || body[key] === undefined) delete body[key];
  }
  return body;
}
