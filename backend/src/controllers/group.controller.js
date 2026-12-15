/**
 * The HTTP part of /api/groups (Phase 3). The rules are in services/group.service.js.
 */

const groupService = require('../services/group.service');
const { requestContext } = require('../services/audit.service');
const { GROUP_STATUS } = require('../models/enums');

const groupController = {
  /** GET /api/groups → 200 { items } */
  async list(req, res) {
    res.json(await groupService.listGroups(req.user, req.validQuery));
  },

  /** GET /api/groups/:id → 200 { group, members, courses, permissions } */
  async get(req, res) {
    res.json(await groupService.getGroup(req.user, req.params.id));
  },

  /** POST /api/groups → 201 group */
  async create(req, res) {
    res.status(201).json(await groupService.createGroup(req.user, req.body, { ctx: requestContext(req) }));
  },

  /** PATCH /api/groups/:id → 200 group */
  async update(req, res) {
    res.json(await groupService.updateGroup(req.user, req.params.id, req.body, { ctx: requestContext(req) }));
  },

  /** POST /api/groups/:id/archive → 200 group */
  async archive(req, res) {
    res.json(await groupService.setGroupStatus(req.user, req.params.id, GROUP_STATUS.ARCHIVED, { ctx: requestContext(req) }));
  },

  /** POST /api/groups/:id/restore → 200 group */
  async restore(req, res) {
    res.json(await groupService.setGroupStatus(req.user, req.params.id, GROUP_STATUS.ACTIVE, { ctx: requestContext(req) }));
  },
};

module.exports = { groupController };
