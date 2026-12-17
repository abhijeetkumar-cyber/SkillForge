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
 * With SERVE_CLIENT=true (ADR-013) there is no Pages proxy: the browser calls Render directly, so no
 * secret is asked. Render's own edge is Cloudflare, which writes the visitor's address into
 * CF-Connecting-IP and replaces a value that the visitor sends. X-SF-Client-IP is ignored there,
 * because anybody could send it.
 *
 * In development and tests there is no proxy, so every request passes and the
 * client IP is the address of the connection.
 *
 * Also sets req.clientIp for later middleware (rate limits, audit logs).
 */

const net = require('node:net');
const { ApiError } = require('../utils/ApiError');
const { safeCompare } = require('../utils/safeCompare');

function proxyGuard({ isProduction, proxySecret, serveClient = false }) {
  return function checkProxySecret(req, res, next) {
    // The IP address of whoever opened the connection to this server.
    const connectionIp = req.socket.remoteAddress;

    // No proxy outside production.
    if (!isProduction) {
      req.clientIp = connectionIp;
      return next();
    }

    // This server sends the website itself: browsers call it directly, through Render's edge.
    if (serveClient) {
      const edgeIp = req.get('cf-connecting-ip');
      req.clientIp = edgeIp && net.isIP(edgeIp) ? edgeIp : connectionIp;
      return next();
    }

    // Render's health check and the uptime monitor call the API directly (some monitors send HEAD).
    if (['GET', 'HEAD'].includes(req.method) && req.path === '/api/health') {
      req.clientIp = connectionIp;
      return next();
    }

    // Every other production request must carry the right secret.
    if (!safeCompare(req.get('x-proxy-secret'), proxySecret)) {
      // A plain message: it does not tell a stranger that a proxy secret exists.
      return next(new ApiError({ status: 403, code: 'FORBIDDEN', message: 'This request is not allowed.' }));
    }

    // The request came through the Pages Function, so its client IP headers can be trusted.
    // X-SF-Client-IP is set by the Pages Function itself (security audit 2026-12-15, finding M-2):
    // on the hop from Cloudflare to Render, Cloudflare may write its own address into
    // CF-Connecting-IP, which would put every visitor under one rate-limit key.
    // CF-Connecting-IP stays as the fallback for an older proxy. A value that is not an IP is ignored.
    req.clientIp = [req.get('x-sf-client-ip'), req.get('cf-connecting-ip')].find((ip) => ip && net.isIP(ip)) || connectionIp;
    return next();
  };
}

module.exports = { proxyGuard };
