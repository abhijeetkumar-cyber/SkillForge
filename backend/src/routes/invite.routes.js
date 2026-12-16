/**
 * /api/invites/*.
 *
 * Staff routes (logged in, admin or manager): list, options, create, bulk, resend, revoke.
 * Public routes (no account yet; the token in the link is the proof): open and accept.
 *
 * ORDER MATTERS: '/options' must come before '/:token', or Express would read
 * the word "options" as a token.
 */

const { Router } = require('express');
const { ROLES } = require('../models/enums');
const { requireRole } = require('../middleware/requireRole');
const { validate } = require('../middleware/validate');
const { createInviteBody, bulkInviteBody, acceptInviteBody } = require('../validators/invite.validators');
const { inviteController: controller } = require('../controllers/invite.controller');

function createInviteRoutes({ auth, limits }) {
  const router = Router();
  const staff = [auth, requireRole([ROLES.ADMIN, ROLES.MANAGER], 'Only admins and managers can invite people.')];

  router.get('/', ...staff, controller.list);
  router.get('/options', ...staff, controller.options);
  router.post('/', ...staff, limits.inviteSend, validate({ body: createInviteBody }), controller.create);
  router.post('/bulk', ...staff, limits.inviteBulk, validate({ body: bulkInviteBody }), controller.createBulk);
  router.post('/:id/resend', ...staff, limits.inviteSend, limits.inviteResend, controller.resend);
  router.delete('/:id', ...staff, controller.revoke);

  router.get('/:token', limits.inviteOpen, controller.getPublic);
  router.post('/:token/accept', limits.inviteAccept, validate({ body: acceptInviteBody }), controller.accept);

  return router;
}

module.exports = { createInviteRoutes };
