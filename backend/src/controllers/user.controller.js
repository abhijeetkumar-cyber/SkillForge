/**
 * The HTTP part of the user routes (Phase 3). The rules are in
 * services/user.service.js and services/trainer.service.js.
 */

const userService = require('../services/user.service');
const trainerService = require('../services/trainer.service');
const { requestContext } = require('../services/audit.service');
const { ApiError } = require('../utils/ApiError');
const { ROLES } = require('../models/enums');

const userController = {
  /** GET /api/admin/users → 200 { items, total, counts } */
  async list(req, res) {
    res.json(await userService.listUsers(req.validQuery));
  },

  /** POST /api/admin/users → 201 user (an account without an invite; the admin sets the password) */
  async create(req, res) {
    res.status(201).json(await userService.createAccount(req.user, req.body, { ctx: requestContext(req) }));
  },

  /** PATCH /api/admin/users/:id → 200 user */
  async update(req, res) {
    res.json(await userService.updateUser(req.user, req.params.id, req.body, { ctx: requestContext(req) }));
  },

  /** POST /api/admin/users/:id/status → 200 user */
  async setStatus(req, res) {
    res.json(await userService.setUserStatus(req.user, req.params.id, req.body, { ctx: requestContext(req) }));
  },

  /** DELETE /api/admin/users/:id → 200 { id } (the mock answers the id, so the page can drop the row) */
  async remove(req, res) {
    res.json(await userService.deleteUser(req.user, req.params.id, { ctx: requestContext(req) }));
  },

  /**
   * GET /api/users?role=trainer|manager → 200 { items, total }
   * Trainers: managers and admins (to choose a trainer). Managers: admins (the invite and edit forms).
   */
  async listOptions(req, res) {
    const { role } = req.validQuery;
    if (role === ROLES.MANAGER) {
      if (req.user.role !== ROLES.ADMIN) throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only an admin can see the list of managers.' });
      return res.json(await userService.listManagerOptions());
    }
    if (![ROLES.ADMIN, ROLES.MANAGER].includes(req.user.role)) {
      throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only managers and admins can see the list of trainers.' });
    }
    return res.json(await userService.listTrainerOptions());
  },

  /** PATCH /api/users/:userId/trainer → 200 { id, trainer, instruction, assignedAt, previousTrainer } */
  async assignTrainer(req, res) {
    res.json(await trainerService.assignTrainer(req.user, req.params.userId, req.body, { ctx: requestContext(req) }));
  },

  /** GET /api/users/:userId/trainer-history → 200 { items, total } */
  async trainerHistory(req, res) {
    res.json(await trainerService.getTrainerHistory(req.user, req.params.userId));
  },
};

module.exports = { userController };
