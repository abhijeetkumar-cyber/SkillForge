/**
 * The settings of the session cookie (ADR-011, section 3).
 *
 * Phase 2 uses these when a user logs in or out. They are here from Phase 0
 * so the cookie design is fixed before any login code exists.
 *
 * What the browser does with each option:
 * - httpOnly: JavaScript in the page cannot read the cookie, so a script that
 *   an attacker injects cannot steal the session.
 * - secure:   the browser sends the cookie only over https.
 * - sameSite 'lax': the cookie is not sent with requests that other sites
 *   start in the background (protection against CSRF), but it IS sent when a
 *   person clicks a link to SkillForge, for example in an invitation email.
 * - path '/': the cookie belongs to the whole site.
 * - No `domain`: the cookie belongs only to the exact host that set it
 *   (<project>.pages.dev in production), never to other *.pages.dev sites.
 */

/**
 * The cookie name for this environment.
 * Production uses the "__Host-" prefix: the browser then refuses the cookie
 * unless it is Secure, has path "/" and has no domain. That stops a mistake in
 * these settings from ever going live. The prefix needs https, so development
 * (http://localhost) uses a plain name.
 */
function sessionCookieName(config) {
  return config.isProduction ? '__Host-sf_session' : 'sf_session';
}

/** The options for setting the session cookie. `maxAgeMs`: how long it lives. */
function sessionCookieOptions(config, maxAgeMs) {
  return {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeMs,
  };
}

/** The options for deleting the cookie at logout. They must match the ones used to set it. */
function clearSessionCookieOptions(config) {
  const { maxAge, ...options } = sessionCookieOptions(config, 0);
  return options;
}

module.exports = { sessionCookieName, sessionCookieOptions, clearSessionCookieOptions };
