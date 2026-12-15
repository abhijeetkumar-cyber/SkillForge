/**
 * Password hashing with bcrypt (ADR-010).
 *
 * A HASH is a one-way scramble: the server can check a password against the
 * hash, but nobody can turn the hash back into the password. bcrypt is slow on
 * purpose (the "cost"), so trying millions of guesses takes far too long.
 *
 * Cost 12 = 2^12 rounds, about 0.2–0.3 s per hash on a normal server. Tests use
 * cost 4 so they stay fast; the cost is stored inside each hash, so hashes of
 * either cost still verify.
 */

const bcrypt = require('bcrypt');
const { env } = require('../config/env');

const COST = env.isTest ? 4 : 12;

// The same rule as the frontend's password field (authSchemas): 8–72 characters,
// at least one letter and one digit. 72 is bcrypt's limit: it ignores bytes after 72.
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 72;

/** Returns a message when the password breaks the rule, or null when it is fine. */
function passwordProblem(password) {
  if (typeof password !== 'string') return 'Enter a password.';
  if (password.length < PASSWORD_MIN) return `Use ${PASSWORD_MIN} or more characters.`;
  // bcrypt counts bytes, not characters: "é" is 2 bytes in UTF-8.
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX) return `Use ${PASSWORD_MAX} or fewer characters.`;
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Use at least one letter and one number.';
  return null;
}

/** Returns the bcrypt hash of a password. Throws if the password breaks the rule. */
async function hashPassword(password) {
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);
  return bcrypt.hash(password, COST);
}

/** true when the password matches the hash. Never throws for a wrong password. */
async function verifyPassword(password, hash) {
  if (typeof password !== 'string' || typeof hash !== 'string') return false;
  return bcrypt.compare(password, hash);
}

module.exports = { hashPassword, verifyPassword, passwordProblem, PASSWORD_MIN, PASSWORD_MAX };
