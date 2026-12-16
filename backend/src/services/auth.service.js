/**
 * Login, logout and passwords (plan Section 5.2).
 *
 * Services hold the rules and never touch req or res; the controllers do the
 * HTTP part (cookies, status codes). That keeps the rules easy to test.
 */

const mongoose = require('mongoose');
const { User, PasswordReset } = require('../models');
const { USER_STATUS } = require('../models/enums');
const { ApiError } = require('../utils/ApiError');
const { logger } = require('../utils/logger');
const { hashPassword, verifyPassword, weakPasswordProblem } = require('../utils/password');
const { generateToken, hashToken, looksLikeToken } = require('../utils/tokens');
const { createSession, deleteUserSessions } = require('./session.service');
const { recordAudit } = require('./audit.service');
const { sendEmail } = require('./email/email.service');

const RESET_LINK_MINUTES = 60;

// The same answer for "no such email" and "wrong password" (the mock's rule), so the
// login form cannot be used to find out which emails have accounts.
const invalidCredentials = () => new ApiError({ status: 401, code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' });

// A real bcrypt hash of a random password, made once. A login with an unknown
// email still runs one bcrypt comparison against it, so it takes as long as a
// login with a known email (no timing clue).
let dummyHashPromise;
const dummyHash = () => (dummyHashPromise ??= hashPassword(`Dummy1${generateToken()}`));

/**
 * POST /auth/login. Returns { user, token }; the controller puts the token in the cookie.
 * 401 INVALID_CREDENTIALS, 403 ACCOUNT_DEACTIVATED (only after a correct password, as the mock).
 */
async function login({ email, password }, { config, ctx }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordOk = await verifyPassword(password, user ? user.passwordHash : await dummyHash());

  if (!user || !passwordOk) {
    await recordAudit({ action: 'auth.login.failed', target: user ? { type: 'user', id: user._id } : null, changes: { email }, ctx });
    throw invalidCredentials();
  }
  if (user.status !== USER_STATUS.ACTIVE) {
    await recordAudit({ action: 'auth.login.blocked', target: { type: 'user', id: user._id }, ctx });
    throw new ApiError({ status: 403, code: 'ACCOUNT_DEACTIVATED', message: 'This account is deactivated. Contact your HR or L&D admin.' });
  }

  const { token } = await createSession(user, { config, ...ctx });
  user.lastLoginAt = new Date();
  await user.save();
  await recordAudit({ actor: user, action: 'auth.login', target: { type: 'user', id: user._id }, ctx });
  return { user, token };
}

/**
 * POST /auth/password/change: the logged-in user changes their password.
 * Ends EVERY session of the account, then starts a new one for this browser and returns
 * { token } for the cookie (security audit 2026-12-15, finding L-2): the person stays logged in
 * here, but a copy of the old cookie, on another device or in an attacker's hands, stops working.
 */
async function changePassword(user, session, { currentPassword, newPassword }, { config, ctx }) {
  const withHash = await User.findById(user._id).select('+passwordHash');
  if (!(await verifyPassword(currentPassword, withHash.passwordHash))) {
    throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Your current password is not correct.', field: 'currentPassword' });
  }
  const weak = weakPasswordProblem(newPassword, { email: user.email });
  if (weak) throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: weak, field: 'newPassword' });
  withHash.passwordHash = await hashPassword(newPassword);
  withHash.passwordChangedAt = new Date();
  await withHash.save();
  // Every old session ends (this one too); the new session below replaces this browser's.
  const endedSessions = await deleteUserSessions(user._id);
  const { token } = await createSession(withHash, { config, ...ctx });
  await recordAudit({ actor: user, action: 'auth.password.change', target: { type: 'user', id: user._id }, changes: { endedSessions: Math.max(0, endedSessions - 1) }, ctx });
  return { token };
}

/**
 * POST /auth/password/forgot. Always the same answer, whether the email has an
 * account or not. The email is sent in the background, so the answer time does
 * not show whether an email went out.
 */
async function forgotPassword({ email }, { ctx }) {
  const user = await User.findOne({ email, status: USER_STATUS.ACTIVE });
  if (!user) {
    await recordAudit({ action: 'auth.password.forgot.unknown', changes: { email }, ctx });
    return;
  }

  // A new link replaces any older unused one.
  await PasswordReset.deleteMany({ userId: user._id, usedAt: null });
  const token = generateToken();
  await PasswordReset.create({ userId: user._id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_LINK_MINUTES * 60_000) });
  await recordAudit({ actor: user, action: 'auth.password.forgot', target: { type: 'user', id: user._id }, ctx });

  // Not awaited on purpose (see above). A failure is logged; the person can ask again.
  sendEmail({ to: { email: user.email, name: user.name }, template: 'passwordReset', data: { name: user.name, token, minutes: RESET_LINK_MINUTES } }).catch(
    (error) => logger.error({ err: { message: error.message }, userId: String(user._id) }, 'Password reset email failed'),
  );
}

/**
 * POST /auth/password/reset: the token from the email + a new password.
 * The link works once. Ends ALL sessions of the account (someone else may know the old password).
 */
async function resetPassword({ token, password }, { ctx }) {
  const linkInvalid = () => new ApiError({ status: 400, code: 'RESET_LINK_INVALID', message: 'This reset link is not valid or has expired. Ask for a new one.' });
  if (!looksLikeToken(token)) throw linkInvalid();

  // Hash before the transaction: bcrypt is slow, and a transaction should be short.
  const passwordHash = await hashPassword(password);
  const now = new Date();
  let userId;

  // One transaction: the link is used up AND the password changes, or neither happens.
  await mongoose.connection.transaction(async () => {
    // Atomic "use the link": only a row that is still unused and unexpired matches,
    // so two requests with the same link cannot both succeed.
    const reset = await PasswordReset.findOneAndUpdate(
      { tokenHash: hashToken(token), usedAt: null, expiresAt: mongoose.trusted({ $gt: now }) },
      { $set: { usedAt: now } },
      { returnDocument: 'after' },
    );
    if (!reset) throw linkInvalid();

    const user = await User.findById(reset.userId);
    if (!user || user.status !== USER_STATUS.ACTIVE) throw linkInvalid();
    // Inside the transaction: a refused password leaves the link unused, so the person can try again.
    const weak = weakPasswordProblem(password, { email: user.email });
    if (weak) throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: weak, field: 'password' });
    user.passwordHash = passwordHash;
    user.passwordChangedAt = now;
    await user.save();
    await deleteUserSessions(user._id);
    userId = user._id;
  });

  await recordAudit({ actor: { _id: userId }, action: 'auth.password.reset', target: { type: 'user', id: userId }, ctx });
}

module.exports = { login, changePassword, forgotPassword, resetPassword, RESET_LINK_MINUTES };
