/**
 * Phase 8 routes:
 *   GET  /api/supervision                staff        the Trainees page
 *   GET  /api/trainer/overview           trainers
 *   GET  /api/reports                    staff        the Reports page
 *   GET  /api/notifications, GET /unread-count, POST /:id/read, POST /read-all   everyone, own only
 * Also in other routers: GET /api/workspace/overview (organisation.routes.js),
 * GET /api/users/:userId/activity (user.routes.js), POST /api/admin/jobs/run (admin.routes.js).
 */

const { Router } = require('express');
const { ROLES } = require('../models/enums');
const { requireRole } = require('../middleware/requireRole');
const { validate } = require('../middleware/validate');
const { supervisionQuery, reportQuery, notificationListQuery } = require('../validators/report.validators');
const { reportController: c } = require('../controllers/report.controller');

const STAFF = [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER];

/** Mounted at the API root (paths in full). */
function createReportRoutes({ auth }) {
  const router = Router();
  router.get('/supervision', auth, requireRole(STAFF, 'Only managers, trainers and admins can see trainee progress.'), validate({ query: supervisionQuery }), c.supervision);
  router.get('/trainer/overview', auth, requireRole([ROLES.TRAINER], 'Only trainers have this overview.'), c.trainerOverview);
  router.get('/reports', auth, requireRole(STAFF, 'Only staff can see reports.'), validate({ query: reportQuery }), c.reports);
  return router;
}

/** Mounted at /notifications. */
function createNotificationRoutes({ auth }) {
  const router = Router();
  router.use(auth);
  router.get('/', validate({ query: notificationListQuery }), c.notifications);
  router.get('/unread-count', c.unreadCount);
  router.post('/read-all', c.markAllRead);
  router.post('/:id/read', c.markRead);
  return router;
}

module.exports = { createReportRoutes, createNotificationRoutes };
