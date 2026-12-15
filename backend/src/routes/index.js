/**
 * The API's main router. app.js mounts it at /api, so a line here like
 * router.use('/health', ...) answers /api/health.
 *
 * createApiRoutes() is a function (a "factory"), so each app gets its own
 * login check (with its config) and its own rate-limit counters. Tests build
 * several apps; their counters never mix.
 *
 * Each phase adds its areas here:
 *   /auth, /invites                                                  Phase 2
 *   /admin, /users, /departments, /settings, /groups, /workspace     Phase 3
 *   /manage/courses                                                  Phase 4
 *   /files, /storage, /resources, /trainee-resources                 Phase 5
 *   /courses, /assignments, /enrollments, /learning-paths ...        Phase 6
 *   /activities, /submissions (+ learning, profile and review routes) Phase 7
 *   /supervision, /reports, /notifications, /trainer/overview (+ overview, activity, jobs) Phase 8
 */

const { Router } = require('express');
const healthRoutes = require('./health.routes');
const { createAuthRoutes } = require('./auth.routes');
const { createInviteRoutes } = require('./invite.routes');
const { createAdminRoutes } = require('./admin.routes');
const { createUserRoutes } = require('./user.routes');
const { createGroupRoutes } = require('./group.routes');
const { createCourseRoutes } = require('./course.routes');
const { createFileRoutes, createStorageRoutes } = require('./file.routes');
const { createResourceRoutes, createUserResourceRoutes, createTraineeResourceRoutes } = require('./resource.routes');
const { createDepartmentRoutes, createSettingsRoutes, createWorkspaceRoutes } = require('./organisation.routes');
const { createCatalogueRoutes, createAssignmentRoutes } = require('./learning.routes');
const { createActivityRoutes, createSubmissionRoutes } = require('./progress.routes');
const { createReportRoutes, createNotificationRoutes } = require('./report.routes');
const { authenticate } = require('../middleware/authenticate');
const { createRateLimiters } = require('../middleware/rateLimits');

function createApiRoutes({ config }) {
  const router = Router();
  const auth = authenticate({ config });
  // For logout: use the session if there is one, carry on if there is not.
  const optionalAuth = (req, res, next) =>
    Promise.resolve(auth(req, res, () => next())).catch((error) => (error.status === 401 ? next() : next(error)));
  const limits = createRateLimiters();

  router.use('/health', healthRoutes);
  router.use('/auth', createAuthRoutes({ config, auth, optionalAuth, limits }));
  router.use('/invites', createInviteRoutes({ auth, limits }));
  router.use('/admin', createAdminRoutes({ auth }));
  // Before /users, so /users/:userId/resources reaches its own router.
  router.use('/users/:userId/resources', createUserResourceRoutes({ auth }));
  router.use('/users', createUserRoutes({ auth }));
  router.use('/departments', createDepartmentRoutes({ auth }));
  router.use('/settings', createSettingsRoutes({ auth }));
  router.use('/groups', createGroupRoutes({ auth }));
  router.use('/workspace', createWorkspaceRoutes({ auth }));
  router.use('/manage/courses', createCourseRoutes({ auth }));
  router.use('/files', createFileRoutes({ auth, limits }));
  router.use('/storage', createStorageRoutes({ auth }));
  router.use('/resources', createResourceRoutes({ auth }));
  router.use('/trainee-resources', createTraineeResourceRoutes({ auth }));
  router.use('/courses', createCatalogueRoutes({ auth }));
  router.use('/activities', createActivityRoutes({ auth, limits }));
  router.use('/submissions', createSubmissionRoutes({ auth }));
  router.use('/notifications', createNotificationRoutes({ auth }));
  router.use(createAssignmentRoutes({ auth }));
  router.use(createReportRoutes({ auth }));

  return router;
}

module.exports = { createApiRoutes };
