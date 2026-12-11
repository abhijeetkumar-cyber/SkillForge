// The role values.
import { ROLES } from '@/constants/roles';
// The saved settings object.
import { saveSettings, settings } from '@/data/settings';
// The users table, for the name of the last person who changed the settings.
import { users } from '@/data/users';
// Fake network time.
import { wait } from '@/lib/wait';
// The schema of the form.
import { settingsSchema } from '@/schemas/settingsSchemas';
// The role check.
import { requireRole } from '@/services/accessRules';
// The logged-in user of this request.
import { requireRequestUser } from '@/services/mockSession';
// Checks a body with a schema; throws a 422 ApiError with the field.
import { parseBody } from '@/services/validate';

/*
 * Mock of the settings API (Phase 2: Express + Prisma):
 *   GET   /api/settings    getSettings()        (admin)
 *   PATCH /api/settings    updateSettings(body) (admin)
 * The other services read the values through currentSettings(), not through these calls.
 */

// Fake network time, in milliseconds.
const LATENCY_MS = 300;

/** The settings the services use now. A plain function: no login and no latency. */
export function currentSettings() {
  // A copy, so a caller cannot change the saved object.
  return { ...settings };
}

/** The settings as the API sends them: the values and who changed them last. */
function toPublicSettings() {
  // The person who saved the settings last, or null.
  const person = users.find((candidate) => candidate.id === settings.updatedById);
  return {
    inviteValidDays: settings.inviteValidDays,
    fallingBehindIdleDays: settings.fallingBehindIdleDays,
    updatedAt: settings.updatedAt,
    updatedBy: person ? { id: person.id, name: person.name } : null,
  };
}

/**
 * GET /api/settings
 * 200: { inviteValidDays, fallingBehindIdleDays, updatedAt, updatedBy }   403: FORBIDDEN (not an admin)
 */
export async function getSettings() {
  // 401 when nobody is logged in.
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  // Only the admin sees the settings page.
  requireRole(viewer, [ROLES.ADMIN], 'Only an admin can see the settings.');
  return toPublicSettings();
}

/**
 * PATCH /api/settings
 * Body: { inviteValidDays, fallingBehindIdleDays }
 * 200: the new settings   403: FORBIDDEN   422: VALIDATION_ERROR (field)
 */
export async function updateSettings(input) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN], 'Only an admin can change the settings.');
  // Check the body again: never trust the browser.
  const values = parseBody(settingsSchema, input);
  // Change the saved object in place, so every service sees the new values at once.
  Object.assign(settings, values, { updatedAt: new Date().toISOString(), updatedById: viewer.id });
  saveSettings();
  return toPublicSettings();
}
