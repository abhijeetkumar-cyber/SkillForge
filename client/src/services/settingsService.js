// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/**
 * The settings API (Phase 9: the real API; backend Phase 3). Admins only: others get 403 FORBIDDEN.
 * The server reads the values itself (invite link days, falling-behind days); the browser only shows and edits them.
 */

/**
 * GET /api/settings
 * 200: { inviteValidDays, fallingBehindIdleDays, updatedAt, updatedBy }  (updatedAt and updatedBy are null until a save)
 */
export async function getSettings() {
  return api.get('/settings');
}

/**
 * PATCH /api/settings
 * Body: { inviteValidDays, fallingBehindIdleDays }  (whole numbers: invite 1 to 30, falling behind 3 to 60)
 * 200: the new settings   422: VALIDATION_ERROR (field)
 */
export async function updateSettings(input) {
  return api.patch('/settings', input);
}
