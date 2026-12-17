/**
 * /api/admin/* (Phase 3): admins only. Every route here runs authenticate()
 * (401 without a session) and then the admin check (403 for other roles).
 */

const { Router } = require('express');
const { ROLES } = require('../models/enums');
const { requireRole } = require('../middleware/requireRole');
const { validate } = require('../middleware/validate');
const { createAccountBody, updateUserBody, userStatusBody, adminUserListQuery } = require('../validators/user.validators');
const { departmentBody, auditLogQuery } = require('../validators/organisation.validators');
const { userController } = require('../controllers/user.controller');
const { organisationController: org } = require('../controllers/organisation.controller');
const { reportController } = require('../controllers/report.controller');

function createAdminRoutes({ auth }) {
  const router = Router();
  const admin = (message) => [auth, requireRole([ROLES.ADMIN], message)];
  const users = admin('Only an admin can manage users.');
  const organisation = admin('Only an admin can manage the organisation.');

  router.get('/users', ...users, validate({ query: adminUserListQuery }), userController.list);
  router.post('/users', ...users, validate({ body: createAccountBody }), userController.create);
  router.patch('/users/:id', ...users, validate({ body: updateUserBody }), userController.update);
  router.post('/users/:id/status', ...users, validate({ body: userStatusBody }), userController.setStatus);
  router.delete('/users/:id', ...users, userController.remove);

  router.get('/departments', ...organisation, org.listDepartmentDetails);
  router.post('/departments', ...organisation, validate({ body: departmentBody }), org.createDepartment);
  router.patch('/departments/:id', ...organisation, validate({ body: departmentBody }), org.updateDepartment);
  router.delete('/departments/:id', ...organisation, org.deleteDepartment);
  router.get('/teams', ...organisation, org.listTeams);
  router.get('/roles', ...organisation, org.listRoles);

  // Phase 8: run the daily jobs now (reminders at once, whatever the hour).
  router.post('/jobs/run', ...admin('Only an admin can run the daily jobs.'), reportController.runJobs);

  router.get('/audit-logs', ...admin('Only an admin can see the audit log.'), validate({ query: auditLogQuery }), org.listAuditLogs);

  return router;
}

module.exports = { createAdminRoutes };
