/**
 * Compares two secret strings in "constant time".
 *
 * Why not `a === b`? A normal comparison stops at the first different
 * character, so it answers a little faster when the first characters are
 * wrong. By measuring many answers, an attacker could guess a secret one
 * character at a time ("timing attack"). crypto.timingSafeEqual always takes
 * the same time.
 *
 * timingSafeEqual needs two inputs of the same length, so both strings are
 * first turned into SHA-256 digests (always 32 bytes). This also hides the
 * length of the real secret.
 */

const crypto = require('node:crypto');

function safeCompare(a, b) {
  // A missing value never matches.
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

module.exports = { safeCompare };
