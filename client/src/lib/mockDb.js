/**
 * A tiny "database" for mock services that must keep data after a page refresh.
 * Each table is a JSON value in localStorage. In Phase 2 PostgreSQL takes over and
 * this file goes away; the services keep the same function names and answers.
 */

// Every key starts with this text, so the app's tables are easy to find and remove.
const PREFIX = 'skillforge.mockdb.';

/** Read a table, or return "fallback" when it does not exist or cannot be read. */
export function loadTable(name, fallback) {
  try {
    // The stored text, or null.
    const raw = localStorage.getItem(PREFIX + name);
    // Turn the JSON text back into data.
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    // Storage blocked (private mode) or broken JSON: start empty.
    return fallback;
  }
}

/** Save a table. Fails quietly when storage is blocked: the data then lasts until the page reloads. */
export function saveTable(name, value) {
  try {
    localStorage.setItem(PREFIX + name, JSON.stringify(value));
  } catch {
    // Nothing else to do: the in-memory data still works for this visit.
  }
}
