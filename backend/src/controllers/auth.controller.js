/**
 * The HTTP part of /api/auth: read the request, call the service, send the answer.
 * The session token travels ONLY in the httpOnly cookie, never in a response body,
 * so page JavaScript (or an injected script) can never read it.
 */

const authService = require('../services/auth.service');
const { deleteSession } = require('../services/session.service');
const { requestContext } = require('../services/audit.service');
const { toPublicUser } = require('../services/presenters');
const { sessionCookieName, sessionCookieOptions, clearSessionCookieOptions } = require('../config/cookies');
const { DAY_MS } = require('../services/session.service');

function createAuthController({ config }) {
  const cookieName = sessionCookieName(config);

  return {
    /** POST /api/auth/login → 200 { user } + Set-Cookie */
    async login(req, res) {
      const { user, token } = await authService.login(req.body, { config, ctx: requestContext(req) });
      // The cookie lives as long as the absolute session limit; the server checks the sliding expiry.
      res.cookie(cookieName, token, sessionCookieOptions(config, config.SESSION_MAX_DAYS * DAY_MS));
      res.status(200).json({ user: toPublicUser(user) });
    },

    /** POST /api/auth/logout → 204. Works without a session too (logging out twice is fine). */
    async logout(req, res) {
      if (req.authSession) await deleteSession(req.authSession._id);
      res.clearCookie(cookieName, clearSessionCookieOptions(config));
      res.status(204).end();
    },

    /** GET /api/auth/me → 200 user (the mock's getCurrentUser()) */
    async me(req, res) {
      res.json(toPublicUser(req.user));
    },

    /** POST /api/auth/password/change → 204 */
    async changePassword(req, res) {
      await authService.changePassword(req.user, req.authSession, req.body, { ctx: requestContext(req) });
      res.status(204).end();
    },

    /** POST /api/auth/password/forgot → 202, always the same answer */
    async forgotPassword(req, res) {
      await authService.forgotPassword(req.body, { ctx: requestContext(req) });
      res.status(202).json({ message: 'If an account uses this email, we sent a link to reset the password. Check your inbox.' });
    },

    /** POST /api/auth/password/reset → 204 */
    async resetPassword(req, res) {
      await authService.resetPassword(req.body, { ctx: requestContext(req) });
      res.clearCookie(cookieName, clearSessionCookieOptions(config));
      res.status(204).end();
    },
  };
}

module.exports = { createAuthController };
