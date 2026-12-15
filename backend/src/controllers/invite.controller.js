/**
 * The HTTP part of /api/invites. The rules (who may invite whom, the email
 * checks, the transaction) are in services/invite.service.js.
 */

const inviteService = require('../services/invite.service');
const { requestContext } = require('../services/audit.service');

const inviteController = {
  /** GET /api/invites → 200 { items, total } */
  async list(req, res) {
    res.json(await inviteService.listInvites(req.user));
  },

  /** GET /api/invites/options → 200 { departments, managers, trainers } */
  async options(req, res) {
    res.json(await inviteService.getInviteOptions(req.user));
  },

  /** POST /api/invites → 201 invite (with invitePath, shown only now) */
  async create(req, res) {
    res.status(201).json(await inviteService.createInvite(req.user, req.body, { ctx: requestContext(req) }));
  },

  /** POST /api/invites/bulk → 201 { created, failed } */
  async createBulk(req, res) {
    res.status(201).json(await inviteService.createInvites(req.user, req.body, { ctx: requestContext(req) }));
  },

  /** POST /api/invites/:id/resend → 200 invite (with the new invitePath) */
  async resend(req, res) {
    res.json(await inviteService.resendInvite(req.user, req.params.id, { ctx: requestContext(req) }));
  },

  /** DELETE /api/invites/:id → 204 */
  async revoke(req, res) {
    await inviteService.revokeInvite(req.user, req.params.id, { ctx: requestContext(req) });
    res.status(204).end();
  },

  /** GET /api/invites/:token → 200 public invite (no login) */
  async getPublic(req, res) {
    res.json(await inviteService.getPublicInvite(req.params.token));
  },

  /** POST /api/invites/:token/accept → 201 { user } (no login; the client opens /login) */
  async accept(req, res) {
    res.status(201).json(await inviteService.acceptInvite(req.params.token, req.body, { ctx: requestContext(req) }));
  },
};

module.exports = { inviteController };
