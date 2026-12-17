/**
 * originCheck: protection against CSRF (cross-site request forgery).
 *
 * The attack: a user is logged in to SkillForge. They visit evil.example,
 * which secretly sends `POST /api/invites` to SkillForge. The browser adds
 * the user's session cookie automatically, so without a check the request
 * would run as that user.
 *
 * Two defences work together (ADR-011):
 * 1. The session cookie is SameSite=Lax, so browsers do not send it with
 *    background POST requests from other sites.
 * 2. This middleware: every request that CHANGES data (POST, PUT, PATCH,
 *    DELETE) must say it comes from our own site.
 *
 * How we know where a request comes from:
 * - Browsers add an `Origin` header to every POST/PUT/PATCH/DELETE. It must
 *   be exactly APP_ORIGIN (http://localhost:5173 or https://<project>.pages.dev).
 * - Modern browsers also add `Sec-Fetch-Site`. "cross-site" means another site.
 * - No Origin header at all means the request did not come from a web page
 *   (Postman, curl, a server). Such a request cannot carry a victim's
 *   cookies, so it is not a CSRF risk, and it is allowed. It still needs a
 *   valid login for any protected route.
 *
 * With SERVE_CLIENT=true (ADR-013) this server sends the website too, so the
 * page and the API share one address. Then an Origin equal to this server's
 * own address (https:// + the Host header the browser sent) is also our app,
 * even if APP_ORIGIN was set to another address by mistake. A page on another
 * website still sends its own Origin, which never matches our Host, so the
 * CSRF protection stays. Email links still use APP_ORIGIN: keep it right.
 *
 * GET, HEAD and OPTIONS only read data, so they are not checked.
 */

const { ApiError } = require('../utils/ApiError');

// Methods that never change data.
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** The address of this server as the browser sees it: https://<Host> (http:// outside production). */
function ownOrigin(req, isProduction) {
  const host = req.get('host');
  if (!host) return null;
  return `${isProduction ? 'https' : req.protocol}://${host}`;
}

function originCheck({ appOrigin, serveClient = false, isProduction = false }) {
  // The same error for both checks.
  const forbidden = () =>
    new ApiError({ status: 403, code: 'ORIGIN_NOT_ALLOWED', message: 'This request must come from the SkillForge app.' });

  return function checkOrigin(req, res, next) {
    // Reading is always fine.
    if (SAFE_METHODS.has(req.method)) return next();

    const origin = req.get('origin');

    // A browser said where the request comes from: it must be our app.
    if (origin) {
      if (origin === appOrigin) return next();
      // One server for the website and the API: the page's own address is our app too.
      if (serveClient && origin === ownOrigin(req, isProduction)) return next();
      return next(forbidden());
    }

    // No Origin, but the browser says "another site": refuse.
    if (req.get('sec-fetch-site') === 'cross-site') return next(forbidden());

    // Not from a browser page (Postman, curl, a server): allowed.
    return next();
  };
}

module.exports = { originCheck };
