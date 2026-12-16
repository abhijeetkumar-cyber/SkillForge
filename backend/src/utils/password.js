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

const crypto = require('node:crypto');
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

// Words that start almost every guessing list. A password made of one of these plus digits or
// symbols ("Password123", "P@ssw0rd!", "Welcome2026") follows the length rule but falls in minutes.
const COMMON_WORDS = new Set([
  'password', 'passwort', 'passcode', 'pass', 'welcome', 'admin', 'administrator', 'root', 'user', 'guest', 'test', 'testing', 'demo', 'default',
  'login', 'letmein', 'changeme', 'secret', 'master', 'access', 'hello', 'qwerty', 'qwertyuiop', 'qwert', 'asdf', 'asdfgh', 'asdfghjkl', 'zxcvbn',
  'zxcvbnm', 'abc', 'abcd', 'abcde', 'abcdef', 'abcdefg', 'abcdefgh', 'iloveyou', 'monkey', 'dragon', 'football', 'baseball', 'cricket', 'sunshine',
  'princess', 'superman', 'batman', 'shadow', 'michael', 'trustno', 'starwars', 'freedom', 'whatever', 'computer', 'internet', 'samsung', 'google',
  'india', 'bharat', 'krishna', 'summer', 'winter', 'spring', 'autumn', 'january', 'december', 'monday', 'friday',
  'company', 'office', 'employee', 'manager', 'trainer', 'trainee', 'training', 'skillforge', 'edunova',
]);
// Keyboard patterns where the digits sit between the letters.
const COMMON_PATTERNS = new Set(['1q2w3e4r', '1q2w3e4r5t', 'q1w2e3r4', '1qaz2wsx', 'qazwsx123', 'a1b2c3d4', '1a2b3c4d', 'abcd1234', '123qweasd', '123456789a']);
// Letters that people swap for look-alikes: "p@ssw0rd" is still "password".
const LOOK_ALIKES = { '@': 'a', 4: 'a', 3: 'e', 1: 'i', '!': 'i', 0: 'o', $: 's', 5: 's', 7: 't' };

/**
 * Returns a message when a NEW password is easy to guess, or null when it is fine.
 * email (optional): the password must not be built from the account's own address.
 * This check is for passwords people choose (invite, reset, change, create-admin). It is not part
 * of passwordProblem(), because a login must still accept an older password.
 */
function weakPasswordProblem(password, { email } = {}) {
  const lower = String(password ?? '').toLowerCase();
  // The word that is left without the digits and symbols around it.
  const core = lower.replace(/^[^a-z@$]+|[^a-z]+$/g, '');
  const word = core.replace(/[@$!013457]/g, (character) => LOOK_ALIKES[character]);
  const tooCommon = COMMON_PATTERNS.has(lower) || COMMON_WORDS.has(core) || COMMON_WORDS.has(word) || new Set(word).size <= 2;
  if (tooCommon) return 'This password is too easy to guess. Use a few unrelated words, or a longer mix of letters and numbers.';
  const account = String(email ?? '').toLowerCase().split('@')[0];
  if (account.length >= 4 && lower.includes(account)) return 'Do not use your email address in your password.';
  return null;
}

// No 0/O, 1/l/I: easy to read and type.
const READABLE = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** A random password like "kT7m-Xw4p-Rb9d-Hq3s" (for the scripts). It always follows the password rule. */
function generatePassword() {
  for (;;) {
    const groups = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => READABLE[crypto.randomInt(READABLE.length)]).join(''));
    const password = groups.join('-');
    if (!passwordProblem(password) && !weakPasswordProblem(password)) return password;
  }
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

module.exports = { hashPassword, verifyPassword, passwordProblem, weakPasswordProblem, generatePassword, PASSWORD_MIN, PASSWORD_MAX };
