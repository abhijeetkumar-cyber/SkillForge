// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/**
 * The admin user API (Phase 9: the real API; backend Phase 3). Admins only: others get 403 FORBIDDEN.
 *
 * New people join through an invite (inviteService.createInvite), or an admin makes the account
 * directly with a password (createAccount). The server keeps the teams whole:
 * a manager with a team or a trainer with trainees cannot change role or be deactivated (409 HAS_TEAM,
 * HAS_TRAINEES), an admin cannot change their own role (409 OWN_ACCOUNT), and one active admin always stays
 * (409 LAST_ADMIN). Delete works only for an account with no history (409 HAS_HISTORY: deactivate instead).
 *
 * The user in the list: { id, name, email, employeeId, jobTitle, role, status, department, manager, trainer,
 * teamSize, traineeCount, createdAt, permissions: { canDelete } }.
 */

/**
 * GET /api/admin/users?search=&role=&departmentId=&status=
 * 200: { items: [user], total, counts: { active, deactivated } }  A to Z
 */
export async function listUsers(filters = {}) {
  return api.get('/admin/users', { query: filters });
}

/**
 * POST /api/admin/users  Body: { name, email, role, departmentId, jobTitle, managerId, trainerId, password }
 * An account without an invite: it is active at once, and the person logs in with this email and password.
 * The server emails a short "your account is ready" note (never the password).
 * 201: user   409: USER_EXISTS (field email)   422: VALIDATION_ERROR (field: password, managerId ...)
 */
export async function createAccount(input) {
  return api.post('/admin/users', input);
}

/**
 * PATCH /api/admin/users/:id  Body: { name, jobTitle, employeeId, role, departmentId, managerId, trainerId }
 * 200: user   404: USER_NOT_FOUND
 * 409: EMPLOYEE_ID_EXISTS, HAS_TEAM, HAS_TRAINEES, OWN_ACCOUNT, LAST_ADMIN   422: VALIDATION_ERROR (field)
 */
export async function updateUser(userId, input) {
  return api.patch(`/admin/users/${encodeURIComponent(userId)}`, input);
}

/**
 * POST /api/admin/users/:id/status  Body: { status: 'active' | 'deactivated' }
 * Deactivate ends every session of the person at once; their history stays. Reactivate sends an email.
 * 200: user   404: USER_NOT_FOUND   409: HAS_TEAM, HAS_TRAINEES, OWN_ACCOUNT, LAST_ADMIN
 */
export async function setUserStatus(userId, status) {
  return api.post(`/admin/users/${encodeURIComponent(userId)}/status`, { status });
}

/**
 * DELETE /api/admin/users/:id
 * 200: { id }   404: USER_NOT_FOUND   409: OWN_ACCOUNT, LAST_ADMIN, HAS_HISTORY (the message lists the history)
 */
export async function deleteUser(userId) {
  return api.delete(`/admin/users/${encodeURIComponent(userId)}`);
}
