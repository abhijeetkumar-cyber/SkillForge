/**
 * The server's logger (pino).
 *
 * Why not console.log? pino writes one JSON line per event, with a level
 * (info, warn, error ...), a time and a request id. Render's log viewer can
 * search these lines. In development, pino-pretty prints them in readable colours.
 *
 * Security: `redact` replaces secrets with "[Redacted]" before anything is
 * written, even if a developer logs a whole request or object by mistake.
 */

const pino = require('pino');
const { env } = require('../config/env');

const logger = pino({
  // Tests run with LOG_LEVEL=silent so the test output stays clean.
  level: env.LOG_LEVEL,

  redact: {
    paths: [
      // Request and response headers that carry the session or secrets.
      'req.headers.cookie',
      'req.headers.authorization',
      'req.headers["x-proxy-secret"]',
      'res.headers["set-cookie"]',
      // Fields with these names, at the top level or one level down.
      'password',
      '*.password',
      'passwordHash',
      '*.passwordHash',
      'token',
      '*.token',
      'apiKey',
      '*.apiKey',
    ],
    censor: '[Redacted]',
  },

  // Readable, coloured lines while developing; plain JSON lines in production.
  transport: env.NODE_ENV === 'development' ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } : undefined,
});

/**
 * A request URL that is safe to write to the log (security audit 2026-12-15, finding M-1).
 * Invite links put their one-time token in the path (GET /api/invites/<token>), and the
 * memory storage puts a signature in the query. A log line must never hold either, so:
 * - a path part with the shape of one of our tokens (43 base64url characters) becomes [token],
 * - the query string is dropped (filters are not needed to read a log line).
 */
const TOKEN_SEGMENT = /(^|\/)[A-Za-z0-9_-]{43}(?=\/|$)/g;
function redactUrl(url) {
  const path = String(url ?? '').split('?')[0];
  return path.replace(TOKEN_SEGMENT, '$1[token]');
}

module.exports = { logger, redactUrl };
