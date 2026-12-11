// The saved-table helpers.
import { loadTable, saveTable } from '@/lib/mockDb';
// The defaults come from the constants, so the first run behaves as before.
import { INVITE_VALID_DAYS } from '@/constants/invites';
import { FALLING_BEHIND_IDLE_DAYS } from '@/constants/training';

/*
 * The platform settings that the admin can change on the Settings page.
 * One object (not a list): { inviteValidDays, fallingBehindIdleDays, updatedAt, updatedById }.
 * The services read these values at the time of each request:
 *   inviteValidDays        inviteService (a new or resent invite link works for this many days)
 *   fallingBehindIdleDays  supervisionService (no activity for this many days = falling behind)
 * Phase 2: a settings table with one row.
 */
const TABLE = 'settings.v1';

// The values before the admin changes anything.
export const DEFAULT_SETTINGS = Object.freeze({
  inviteValidDays: INVITE_VALID_DAYS,
  fallingBehindIdleDays: FALLING_BEHIND_IDLE_DAYS,
  updatedAt: null,
  updatedById: null,
});

// The saved object, with the defaults under it (a later version can add a field safely).
export const settings = { ...DEFAULT_SETTINGS, ...loadTable(TABLE, {}) };

/** Save the settings after a change. */
export function saveSettings() {
  saveTable(TABLE, settings);
}
