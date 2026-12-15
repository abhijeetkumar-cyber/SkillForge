/**
 * /api/groups/* (Phase 3): staff only (admins, managers, trainers).
 * Whose group it is (yours, or any for an admin) is checked in the service.
 * POST /groups/:id/assignments (Phase 6) assigns courses to chosen members (services/enrollment.service.js).
 */

const { Router } = require('express');
const { ROLES } = require('../models/enums');
const { requireRole } = require('../middleware/requireRole');
const { validate } = require('../middleware/validate');
const { groupBody, groupListQuery } = require('../validators/group.validators');
const { groupController: controller } = require('../controllers/group.controller');
const { groupAssignBody } = require('../validators/learning.validators');
const { learningController } = require('../controllers/learning.controller');

function createGroupRoutes({ auth }) {
  const router = Router();
  const staff = [auth, requireRole([ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only staff manage groups.')];

  router.get('/', ...staff, validate({ query: groupListQuery }), controller.list);
  router.post('/', ...staff, validate({ body: groupBody }), controller.create);
  router.get('/:id', ...staff, controller.get);
  router.patch('/:id', ...staff, validate({ body: groupBody }), controller.update);
  router.post('/:id/archive', ...staff, controller.archive);
  router.post('/:id/restore', ...staff, controller.restore);
  // Phase 6: courses for chosen members of the group.
  router.post('/:id/assignments', ...staff, validate({ body: groupAssignBody }), learningController.assignGroup);

  return router;
}

module.exports = { createGroupRoutes };
