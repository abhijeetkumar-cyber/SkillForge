// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/**
 * The organisation API (Phase 9: the real API; backend Phase 3). Admins only: others get 403 FORBIDDEN.
 *
 * A department: { id, name, description, createdAt, userCount, traineeCount, managers: [{ id, name }] }
 * (the numbers count active people). Department names are unique; case does not count.
 * Teams and roles have endpoints too (GET /api/admin/teams, /api/admin/roles); no page uses them yet.
 */

/** GET /api/admin/departments  200: { items: [department] }  A to Z */
export async function listDepartmentDetails() {
  return api.get('/admin/departments');
}

/** POST /api/admin/departments  Body: { name, description }  201: department   409: DEPARTMENT_EXISTS (field "name") */
export async function createDepartment(input) {
  return api.post('/admin/departments', input);
}

/** PATCH /api/admin/departments/:id  Body: { name, description }  200: department   404   409: DEPARTMENT_EXISTS */
export async function updateDepartment(id, input) {
  return api.patch(`/admin/departments/${encodeURIComponent(id)}`, input);
}

/**
 * DELETE /api/admin/departments/:id
 * Only when no user (of any status), pending invite or library resource uses it.
 * 200: { id }   404: DEPARTMENT_NOT_FOUND   409: DEPARTMENT_IN_USE (the message says what uses it)
 */
export async function deleteDepartment(id) {
  return api.delete(`/admin/departments/${encodeURIComponent(id)}`);
}
