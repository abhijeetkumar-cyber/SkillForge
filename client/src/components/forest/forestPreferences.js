// The app's small localStorage tables (the same store the mock services use).
import { loadTable, saveTable } from '@/lib/mockDb';

/**
 * The visitor's choices for the forest homepage, kept in this browser:
 *   introSeen: the visitor saw the opening once, so later visits play it faster.
 * They are display choices only (no account data), so they stay in the browser in Phase 2 too.
 */

// The table name (the full key is skillforge.mockdb.forestPreferences).
const TABLE = 'forestPreferences';
// The choices of a first visit.
const DEFAULTS = { introSeen: false };

/** The saved choices, with the defaults for anything not saved yet. */
export function loadForestPreferences() {
  return { ...DEFAULTS, ...loadTable(TABLE, {}) };
}

/** Save some choices (the others stay as they are). */
export function saveForestPreferences(changes) {
  saveTable(TABLE, { ...loadForestPreferences(), ...changes });
}
