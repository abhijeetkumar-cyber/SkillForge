/**
 * Builds the Express application: the chain of middleware every request goes
 * through, then the routes, then the error handlers.
 *
 * ORDER MATTERS. Express runs middleware top to bottom:
 *
 *   1. helmet        security headers on every response
 *   2. pino-http     a request id + one log line per request
 *   -  clientSite    only with SERVE_CLIENT=true: the website itself (client/dist), for every address outside /api
 *   3. proxyGuard    production: refuse requests that skipped the Cloudflare proxy (not with SERVE_CLIENT=true)
 *   4. express.json  read JSON bodies (max 100 KB)
 *   5. cookieParser  read cookies into req.cookies (the session cookie)
 *   6. originCheck   refuse data changes that come from another website (CSRF)
 *   7. /api routes   the real work
 *   8. notFound      no route matched → 404
 *   9. errorHandler  every error → one JSON shape
 *
 * This file only BUILDS the app; server.js connects to MongoDB and starts it.
 * Keeping them apart lets tests create the app without opening a port.
 *
 * Not used on purpose: the `cors` package. The browser always calls the API
 * on the app's own origin (Vite proxy in development, the Cloudflare Pages
 * Function in production), so cross-origin access is never needed. Without
 * CORS headers, browsers block other sites from reading our responses (ADR-011).
 */

const crypto = require('node:crypto');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { pinoHttp } = require('pino-http');

const { env } = require('./config/env');
const { logger: baseLogger, redactUrl } = require('./utils/logger');
const { clientSite } = require('./middleware/clientSite');
const { proxyGuard } = require('./middleware/proxyGuard');
const { originCheck } = require('./middleware/originCheck');
const { notFound } = require('./middleware/notFound');
const { errorHandler } = require('./middleware/errorHandler');
const { createApiRoutes } = require('./routes');
const { storage } = require('./services/storage');

/**
 * Creates the app. Tests pass their own `config` (for example production
 * settings) without changing process.env.
 */
function createApp({ config = env, logger = baseLogger, clientDist } = {}) {
  const app = express();

  // 1. Security headers: no MIME sniffing, no framing (clickjacking), HSTS,
  //    a strict Content-Security-Policy, and no "X-Powered-By: Express" header.
  app.use(helmet());

  // 2. A request id for every request, sent back in X-Request-Id, and one
  //    log line when the response finishes. The health check is not logged,
  //    because Render calls it every few seconds.
  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const id = crypto.randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
      // With SERVE_CLIENT=true the website's own files are not logged either.
      autoLogging: { ignore: (req) => req.url === '/api/health' || (config.serveClient && !req.url.startsWith('/api')) },
      // Keep the log line short: method, path, status and time are enough.
      // The path goes through redactUrl(): invite tokens and query strings never reach the log.
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: redactUrl(req.url) }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    }),
  );

  // The website, when this server sends it (ADR-013). Before the API's middleware: pages need no cookie or body.
  if (config.serveClient) app.use(clientSite({ dist: clientDist }));

  // 3. Production only: the request must come through the Cloudflare proxy.
  app.use(proxyGuard({ isProduction: config.isProduction, proxySecret: config.PROXY_SECRET, serveClient: config.serveClient }));

  // 4. JSON bodies. 100 KB is plenty for forms; files never pass through the
  //    API (they go straight to B2, Phase 5).
  // The memory file storage (development and tests, never production): its signed upload
  // and download links point here. Before the JSON parser, because the body is the file itself.
  if (storage.createRoutes && !config.isProduction) app.use('/api/dev-storage', storage.createRoutes());

  app.use(express.json({ limit: '100kb' }));

  // 5. Cookies, as req.cookies.
  app.use(cookieParser());

  // 6. POST/PUT/PATCH/DELETE must come from the SkillForge app.
  app.use(originCheck({ appOrigin: config.APP_ORIGIN, serveClient: config.serveClient, isProduction: config.isProduction }));

  // 7. All API routes live under /api. "no-store": the answers are personal, so no browser or proxy may keep
  //    a copy (after a logout on a shared computer, Back must not show the last person's data).
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', createApiRoutes({ config }));

  // 8 and 9. Nothing matched → 404; any error → JSON error.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
