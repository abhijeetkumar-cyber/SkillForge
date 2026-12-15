/**
 * The login check: "who is sending this request?"
 *
 * Reads the session cookie, finds the session (services/session.service.js)
 * and puts the user on the request:
 *   req.user         the logged-in User document
 *   req.authSession  the Session document (logout and password change need it)
 *
 * No cookie, or a cookie that no longer works → 401 UNAUTHENTICATED, the same
 * code and message as the mock (mockSession.js). The frontend then shows the
 * login page. A cookie that stopped working is also removed from the browser.
 */

const { ApiError } = require('../utils/ApiError');
const { sessionCookieName, clearSessionCookieOptions } = require('../config/cookies');
const { findSession } = require('../services/session.service');

const SESSION_ENDED = 'Your session has ended. Log in again.';

function authenticate({ config }) {
  const cookieName = sessionCookieName(config);

  return async function authenticateRequest(req, res, next) {
    const token = req.cookies?.[cookieName];
    const found = token ? await findSession(token, { config }) : null;

    if (!found) {
      if (token) res.clearCookie(cookieName, clearSessionCookieOptions(config));
      throw new ApiError({ status: 401, code: 'UNAUTHENTICATED', message: SESSION_ENDED });
    }

    req.user = found.user;
    req.authSession = found.session;
    next();
  };
}

module.exports = { authenticate, SESSION_ENDED };
