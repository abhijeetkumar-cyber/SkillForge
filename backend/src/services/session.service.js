/**
 * Server-side login sessions (ADR-011).
 *
 * Login → createSession(): a random token goes to the browser in the httpOnly
 * cookie; the Session row keeps only its hash.
 * Each request → findSession(): hash the cookie, find the row, check the two
 * expiry times and that the user is still active.
 *
 * Two expiry times:
 *   expiresAt          "sliding": moves forward while the person keeps using
 *                      the app (SESSION_DAYS after the last use)
 *   absoluteExpiresAt  fixed at login (SESSION_MAX_DAYS): even an account used
 *                      every day must log in again after this
 */

const mongoose = require('mongoose');
const { Session, User } = require('../models');
const { USER_STATUS } = require('../models/enums');
const { generateToken, hashToken, looksLikeToken } = require('../utils/tokens');

const DAY_MS = 24 * 60 * 60 * 1000;
// Write the "last seen" time at most every 15 minutes, not on every request.
const TOUCH_EVERY_MS = 15 * 60 * 1000;

/**
 * Creates a session for a user. Returns { token, session }.
 * The token goes into the cookie and is never stored.
 */
async function createSession(user, { config, ip = null, userAgent = null, now = new Date() }) {
  const token = generateToken();
  const session = await Session.create({
    tokenHash: hashToken(token),
    userId: user._id,
    expiresAt: new Date(now.getTime() + config.SESSION_DAYS * DAY_MS),
    absoluteExpiresAt: new Date(now.getTime() + config.SESSION_MAX_DAYS * DAY_MS),
    lastSeenAt: now,
    ip,
    userAgent: userAgent ? String(userAgent).slice(0, 300) : null,
  });
  return { token, session };
}

/**
 * Finds the valid session of a cookie token. Returns { session, user } or null.
 * null for: no or malformed token, unknown token, an expired session, or a
 * user who is gone or deactivated. Expired rows are deleted here too (the TTL
 * index also removes them, but only about once a minute).
 */
async function findSession(token, { config, now = new Date() }) {
  if (!looksLikeToken(token)) return null;

  const session = await Session.findOne({ tokenHash: hashToken(token) });
  if (!session) return null;

  if (session.expiresAt <= now || session.absoluteExpiresAt <= now) {
    await session.deleteOne();
    return null;
  }

  const user = await User.findById(session.userId);
  if (!user || user.status !== USER_STATUS.ACTIVE) {
    await session.deleteOne();
    return null;
  }

  // Slide the expiry forward, but never past the absolute limit.
  if (now - session.lastSeenAt >= TOUCH_EVERY_MS) {
    const slid = new Date(Math.min(now.getTime() + config.SESSION_DAYS * DAY_MS, session.absoluteExpiresAt.getTime()));
    session.lastSeenAt = now;
    session.expiresAt = slid;
    await session.save();
  }

  return { session, user };
}

/**
 * Deletes the session of a cookie token, if there is one (login: the browser's old session ends
 * before a new one starts, so a session never carries over into another login; finding L-1).
 */
async function deleteSessionByToken(token) {
  if (!looksLikeToken(token)) return;
  await Session.deleteOne({ tokenHash: hashToken(token) });
}

/** Deletes one session (logout). */
async function deleteSession(sessionId) {
  await Session.deleteOne({ _id: sessionId });
}

/**
 * Deletes every session of a user (password reset, deactivation), or every one
 * except `exceptSessionId` (password change: stay logged in on this device).
 */
async function deleteUserSessions(userId, { exceptSessionId = null } = {}) {
  const filter = { userId };
  // mongoose.trusted(): our own operator, not user input (sanitizeFilter would remove it otherwise).
  if (exceptSessionId) filter._id = mongoose.trusted({ $ne: exceptSessionId });
  const { deletedCount } = await Session.deleteMany(filter);
  return deletedCount;
}

module.exports = { createSession, findSession, deleteSession, deleteSessionByToken, deleteUserSessions, DAY_MS };
