/**
 * proxyGuard: in production, only requests that come through the Cloudflare
 * Pages Function are allowed (ADR-011, section 3).
 *
 * How it works:
 *   Browser → https://<project>.pages.dev/api/...  → Pages Function
 *           → adds the header  X-Proxy-Secret: <PROXY_SECRET>
 *           → https://<service>.onrender.com/api/...  → this middleware checks the header
 *
 * Someone who calls the onrender.com address directly does not know the
 * secret, so they get 403. That matters because the client IP we use for rate
 * limits comes from the CF-Connecting-IP header, which anybody could fake on a
 * direct call. We trust that header only after the secret matches.
 *
 * Exception: GET /api/health works without the secret, because Render's own
 * health check calls the service directly.
 *
 * In development and tests there is no proxy, so every request passes and the
 * client IP is the address of the connection.
 *
 * Also sets req.clientIp for later middleware (rate limits, audit logs).
 */

const { ApiError } = require('../utils/ApiError');
const { safeCompare } = require('../utils/safeCompare');

function proxyGuard({ isProduction, proxySecret }) {
  return function checkProxySecret(req, res, next) {
    // The IP address of whoever opened the connection to this server.
    const connectionIp = req.socket.remoteAddress;

    // No proxy outside production.
    if (!isProduction) {
      req.clientIp = connectionIp;
      return next();
    }

    // Render's health check calls the API directly.
    if (req.method === 'GET' && req.path === '/api/health') {
      req.clientIp = connectionIp;
      return next();
    }

    // Every other production request must carry the right secret.
    if (!safeCompare(req.get('x-proxy-secret'), proxySecret)) {
      // A plain message: it does not tell a stranger that a proxy secret exists.
      return next(new ApiError({ status: 403, code: 'FORBIDDEN', message: 'This request is not allowed.' }));
    }

    // The request came through Cloudflare, so its CF-Connecting-IP is the real visitor.
    req.clientIp = req.get('cf-connecting-ip') || connectionIp;
    return next();
  };
}

module.exports = { proxyGuard };
