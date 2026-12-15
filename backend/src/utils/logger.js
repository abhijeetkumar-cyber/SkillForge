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

module.exports = { logger };
