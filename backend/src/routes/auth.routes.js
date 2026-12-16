/**
 * /api/auth/*: the URL table. Read each line left to right: the path, the
 * middleware that runs first (rate limit, login check, validation), then the
 * controller. There is NO register or sign-up route (ADR-011: invite-only).
 */

const { Router } = require('express');
const { validate } = require('../middleware/validate');
const { loginBody, changePasswordBody, forgotPasswordBody, resetPasswordBody } = require('../validators/auth.validators');
const { createAuthController } = require('../controllers/auth.controller');

function createAuthRoutes({ config, auth, optionalAuth, limits }) {
  const router = Router();
  const controller = createAuthController({ config });

  router.post('/login', limits.loginPerIp, validate({ body: loginBody }), limits.login, limits.loginPerAccount, controller.login);
  router.post('/logout', optionalAuth, controller.logout);
  router.get('/me', auth, controller.me);
  router.post('/password/change', auth, limits.passwordChange, validate({ body: changePasswordBody }), controller.changePassword);
  router.post('/password/forgot', limits.passwordForgot, validate({ body: forgotPasswordBody }), limits.passwordForgotPerAccount, controller.forgotPassword);
  router.post('/password/reset', limits.passwordReset, validate({ body: resetPasswordBody }), controller.resetPassword);

  return router;
}

module.exports = { createAuthRoutes };
