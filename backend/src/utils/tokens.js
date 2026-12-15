/**
 * Random tokens for links and cookies (sessions, invitations, password resets).
 *
 * A token is 32 random bytes (256 bits) from the operating system's secure
 * random generator, written in base64url (letters, digits, "-" and "_"), so it
 * is safe in a URL and a cookie. Nobody can guess one.
 *
 * The database stores only the SHA-256 HASH of a token. When a request brings
 * a token, the server hashes it and looks the hash up. Someone who reads the
 * database (a backup, a leak) gets hashes, which do not work as links or cookies.
 *
 * Why SHA-256 here and bcrypt for passwords? Passwords are short and people
 * choose them, so they need a slow hash against guessing. These tokens are
 * long and random: guessing is impossible, so a fast hash is enough.
 */

const crypto = require('node:crypto');

const TOKEN_BYTES = 32;
// 32 bytes in base64url = 43 characters.
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** A new random token, for example "q3Vb...". Send it once; store only hashToken(token). */
function generateToken() {
  return crypto.randomBytes(TOKEN_BYTES).toString('base64url');
}

/** The SHA-256 hash of a token, as 64 hex characters. */
function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

/** true when the text has the shape of one of our tokens (a quick check before any database work). */
function looksLikeToken(value) {
  return typeof value === 'string' && TOKEN_PATTERN.test(value);
}

module.exports = { generateToken, hashToken, looksLikeToken };
