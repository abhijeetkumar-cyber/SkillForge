/**
 * Rate limits: stop password guessing and token guessing (plan Section 7).
 *
 * A rate limiter counts requests per key (here: the client's IP address, plus
 * the email for login) in a time window. Over the limit → 429 RATE_LIMITED
 * until the window ends. Package: express-rate-limit (memory store: fine for
 * one Render instance; counts reset when the server restarts).
 *
 * createRateLimiters() makes NEW counters each time, so every app (and every
 * test file) starts from zero.
 *
 * The client IP comes from proxyGuard (req.clientIp): the Cloudflare header in
 * production, only after the proxy secret matched; the socket address otherwise.
 */

const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const MINUTE = 60 * 1000;

/** The key of one client: its IP, with IPv6 addresses grouped per /56 network (one home or office). */
function clientKey(req) {
  return ipKeyGenerator(req.clientIp ?? req.socket.remoteAddress ?? 'unknown');
}

function limiter({ windowMs, limit, key = clientKey }) {
  return rateLimit({
    windowMs,
    limit,
    keyGenerator: key,
    // Send RateLimit-* headers (draft 8 standard), not the old X-RateLimit-* ones.
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    // Our error shape (the same as every other error of the API).
    handler: (req, res) => {
      res.status(429).json({
        error: { code: 'RATE_LIMITED', message: 'Too many attempts. Wait a few minutes and try again.', field: null },
      });
    },
  });
}

function createRateLimiters() {
  return {
    // 10 login attempts per 15 minutes for one IP and email: stops guessing one person's password.
    login: limiter({
      windowMs: 15 * MINUTE,
      limit: 10,
      key: (req) => `${clientKey(req)}|${String(req.body?.email ?? '').trim().toLowerCase()}`,
    }),
    // 50 login attempts per 15 minutes from one IP, whatever the email: stops trying many accounts.
    loginPerIp: limiter({ windowMs: 15 * MINUTE, limit: 50 }),
    // Opening an invite link: 30 per hour per IP (the page may load it twice, and people reload).
    inviteOpen: limiter({ windowMs: 60 * MINUTE, limit: 30 }),
    // Accepting an invite: 10 per hour per IP (the plan).
    inviteAccept: limiter({ windowMs: 60 * MINUTE, limit: 10 }),
    // Forgot password and reset password: 10 per hour per IP each (the plan).
    passwordForgot: limiter({ windowMs: 60 * MINUTE, limit: 10 }),
    passwordReset: limiter({ windowMs: 60 * MINUTE, limit: 10 }),
    // Starting file uploads: 100 per 15 minutes per logged-in user (runs after the login check).
    fileUpload: limiter({ windowMs: 15 * MINUTE, limit: 100, key: (req) => `user:${req.user?._id ?? clientKey(req)}` }),
    // Learning writes (open, video heartbeats, complete): 120 per minute per logged-in user (a heartbeat comes every 5 seconds).
    learningWrites: limiter({ windowMs: MINUTE, limit: 120, key: (req) => `user:${req.user?._id ?? clientKey(req)}` }),
  };
}

module.exports = { createRateLimiters };
