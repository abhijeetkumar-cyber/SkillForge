/**
 * Small organisation areas (Phase 3), each mounted by routes/index.js:
 *   /api/departments        every logged-in user (forms and filters)
 *   /api/settings           admins
 *   /api/workspace/staff    admins and managers (the service checks which list)
 *   /api/workspace/catalogue, /api/workspace/trainees/:userId   staff (Phase 6)
 */

const { Router } = require('express');
const { ROLES } = require('../models/enums');
const { requireRole } = require('../middleware/requireRole');
const { validate } = require('../middleware/validate');
const { settingsBody, staffQuery } = require('../validators/organisation.validators');
const { organisationController: org } = require('../controllers/organisation.controller');
const { catalogueQuery } = require('../validators/learning.validators');
const { learningController: learning } = require('../controllers/learning.controller');
const { reportController } = require('../controllers/report.controller');

function createDepartmentRoutes({ auth }) {
  const router = Router();
  router.get('/', auth, org.listDepartments);
  return router;
}

function createSettingsRoutes({ auth }) {
  const router = Router();
  router.get('/', auth, requireRole([ROLES.ADMIN], 'Only an admin can see the settings.'), org.getSettings);
  router.patch('/', auth, requireRole([ROLES.ADMIN], 'Only an admin can change the settings.'), validate({ body: settingsBody }), org.updateSettings);
  return router;
}

function createWorkspaceRoutes({ auth }) {
  const router = Router();
  router.get('/staff', auth, validate({ query: staffQuery }), org.listStaff);
  // Phase 6.
  const staffOnly = requireRole([ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only admins, managers and trainers use the workspace.');
  router.get('/catalogue', auth, staffOnly, validate({ query: catalogueQuery }), learning.workspaceCatalogue);
  router.get('/trainees/:userId', auth, staffOnly, learning.traineeWorkspace);
  // Phase 8.
  router.get('/overview', auth, staffOnly, reportController.workspaceOverview);
  return router;
}

module.exports = { createDepartmentRoutes, createSettingsRoutes, createWorkspaceRoutes };
