/**
 * The visitor's choices for the forest homepage, kept in this browser:
 *   introSeen: the visitor saw the opening once, so later visits play it faster.
 * They are display choices only (no account data), so they stay in localStorage; the API never sees them.
 */

// The localStorage key (an older name, kept so a saved choice still counts).
const STORAGE_KEY = 'skillforge.mockdb.forestPreferences';
// The choices of a first visit.
const DEFAULTS = { introSeen: false };

/** The saved choices, with the defaults for anything not saved yet. */
export function loadForestPreferences() {
  // try/catch: storage can be blocked (private mode) or hold broken JSON; then use the defaults.
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return { ...DEFAULTS, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return { ...DEFAULTS };
  }
}

/** Save some choices (the others stay as they are). Fails quietly when storage is blocked. */
export function saveForestPreferences(changes) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...loadForestPreferences(), ...changes }));
  } catch {
    // Nothing to do: the choice then lasts until the page reloads.
  }
}
