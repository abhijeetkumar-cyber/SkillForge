// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/**
 * GET /api/departments
 * 200: [{ id, name }]  A to Z (every logged-in user: forms and filters)
 * 401: UNAUTHENTICATED
 */
export async function listDepartments() {
  return api.get('/departments');
}
