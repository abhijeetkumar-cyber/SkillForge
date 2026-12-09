/**
 * Keeps the session token between page loads.
 *
 * Phase 1 keeps it in localStorage, so the login survives a reload.
 * Phase 2: the Express API sets the token in an httpOnly cookie instead.
 * JavaScript cannot read such a cookie, so a script injected into the page
 * cannot steal it. These three functions then become unnecessary.
 */

// The name the token is saved under in localStorage.
// The "skillforge." prefix avoids clashes with other data on the same website.
const TOKEN_KEY = 'skillforge.token';

// Read the saved token. Returns null when there is none.
export function readToken() {
  // try/catch: if the code inside "try" throws an error, the "catch" part runs instead of crashing.
  try {
    // getItem returns the saved text, or null if nothing is saved under this key.
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    // Storage can be blocked (private mode, strict browser settings).
    // Act as if there is no token.
    return null;
  }
}

// Save the token after a successful login.
export function saveToken(token) {
  try {
    // Store the token text under our key. It stays after a page reload.
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Blocked storage: the login lasts until the page reloads.
  }
}

// Remove the token, for example on logout.
export function clearToken() {
  try {
    // Delete our key from localStorage.
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Nothing to remove.
  }
}
