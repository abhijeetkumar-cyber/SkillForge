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

// skipSuccessfulRequests: count only failed requests (status 400 or more), so a person who logs in
// correctly never uses up a limit that is meant for guessing.
function limiter({ windowMs, limit, key = clientKey, skipSuccessfulRequests = false }) {
  return rateLimit({
    windowMs,
    limit,
    keyGenerator: key,
    skipSuccessfulRequests,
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
    // 50 FAILED logins per 15 minutes from one IP, whatever the email: stops trying many accounts.
    // Only failures count: everyone in an office shares one IP, and they all log in at nine o'clock.
    loginPerIp: limiter({ windowMs: 15 * MINUTE, limit: 50, skipSuccessfulRequests: true }),
    // 20 FAILED logins per 15 minutes for one email, from all IPs together (security audit 2026-12-15,
    // finding M-3): stops a password guess spread over many addresses. Only failures count, so the
    // real person can still log in while nobody is guessing; the window is short, so a lock ends soon.
    loginPerAccount: limiter({
      windowMs: 15 * MINUTE,
      limit: 20,
      skipSuccessfulRequests: true,
      key: (req) => `account:${String(req.body?.email ?? '').trim().toLowerCase()}`,
    }),
    // 10 failed password changes per 15 minutes per logged-in user: a stolen session cannot guess the
    // current password (finding L-3).
    passwordChange: limiter({ windowMs: 15 * MINUTE, limit: 10, skipSuccessfulRequests: true, key: (req) => `user:${req.user?._id ?? clientKey(req)}` }),
    // Opening an invite link: 30 links that do not work per hour per IP. Good links are not counted, so a
    // new team can join from one office.
    inviteOpen: limiter({ windowMs: 60 * MINUTE, limit: 30, skipSuccessfulRequests: true }),
    // Accepting an invite: 20 failed tries per hour per IP (a typing mistake counts as one).
    inviteAccept: limiter({ windowMs: 60 * MINUTE, limit: 20, skipSuccessfulRequests: true }),
    // Making invites: each one sends an email, and the free Brevo plan sends 300 a day for the whole company.
    // 60 single invites and 6 lists (of up to 50 people) per hour per person.
    inviteSend: limiter({ windowMs: 60 * MINUTE, limit: 60, key: (req) => `user:${req.user?._id ?? clientKey(req)}` }),
    inviteBulk: limiter({ windowMs: 60 * MINUTE, limit: 6, key: (req) => `user:${req.user?._id ?? clientKey(req)}` }),
    // Resending one invite: 5 per hour, so nobody can fill a person's inbox.
    inviteResend: limiter({ windowMs: 60 * MINUTE, limit: 5, key: (req) => `invite:${req.params.id}` }),
    // Forgot password and reset password: 10 per hour per IP each (the plan).
    passwordForgot: limiter({ windowMs: 60 * MINUTE, limit: 10 }),
    // Reset links for one email: 5 per hour from all IPs together. The answer is the same for an email
    // without an account, so it does not show who has one.
    passwordForgotPerAccount: limiter({ windowMs: 60 * MINUTE, limit: 5, key: (req) => `account:${String(req.body?.email ?? '').trim().toLowerCase()}` }),
    passwordReset: limiter({ windowMs: 60 * MINUTE, limit: 10 }),
    // Starting file uploads: 100 per 15 minutes per logged-in user (runs after the login check).
    fileUpload: limiter({ windowMs: 15 * MINUTE, limit: 100, key: (req) => `user:${req.user?._id ?? clientKey(req)}` }),
    // Learning writes (open, video heartbeats, complete): 120 per minute per logged-in user (a heartbeat comes every 5 seconds).
    learningWrites: limiter({ windowMs: MINUTE, limit: 120, key: (req) => `user:${req.user?._id ?? clientKey(req)}` }),
  };
}

module.exports = { createRateLimiters };
