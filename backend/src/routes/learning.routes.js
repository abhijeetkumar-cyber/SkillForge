/**
 * Phase 6 routes that are not under /users, /groups or /workspace:
 *   /api/courses                 the learner catalogue and course page; who has a course (staff)
 *                                Phase 7: /courses/:id/learning and the demo reset (never in production)
 *   /api/assignable-trainees, /api/enrollments/bulk, /api/assignments   course assignments (staff)
 *   /api/learning-paths, /api/path-templates                             learning paths (staff)
 * Each route checks the login itself (no router.use), so these routers never touch other paths.
 */

const { Router } = require('express');
const { ROLES } = require('../models/enums');
const { requireRole } = require('../middleware/requireRole');
const { validate } = require('../middleware/validate');
const v = require('../validators/learning.validators');
const { learningController: c } = require('../controllers/learning.controller');
const { progressController: p } = require('../controllers/progress.controller');
const { env } = require('../config/env');

const STAFF = [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER];

/** Mounted at /courses. */
function createCatalogueRoutes({ auth }) {
  const router = Router();
  router.get('/', auth, c.catalogue);
  router.get('/:courseId', auth, c.courseDetails);
  router.get('/:courseId/assignments', auth, requireRole(STAFF, 'You cannot see course assignments.'), c.courseAssignments);
  router.get('/:courseId/learning', auth, p.courseLearning);
  // The demo reset exists only outside production (decision 2026-12-13): production answers 404.
  if (env.NODE_ENV !== 'production') router.post('/:courseId/progress/reset', auth, p.resetProgress);
  return router;
}

/** Mounted at the API root: full paths below. */
function createAssignmentRoutes({ auth }) {
  const router = Router();
  router.get('/assignable-trainees', auth, requireRole(STAFF, 'Only staff assign courses.'), c.assignableTrainees);
  router.post(
    '/enrollments/bulk',
    auth,
    requireRole(STAFF, 'Only an admin or a trainee’s manager or trainer can assign courses.'),
    validate({ body: v.bulkAssignBody }),
    c.assignBulk,
  );
  router.get('/assignments', auth, requireRole(STAFF, 'Only staff see assignments.'), validate({ query: v.assignmentListQuery }), c.assignments);
  router.get('/learning-paths', auth, requireRole(STAFF, 'Only staff see learning paths.'), validate({ query: v.pathListQuery }), c.paths);
  router.get('/path-templates', auth, requireRole(STAFF, 'Only staff use path templates.'), c.templates);
  return router;
}

module.exports = { createCatalogueRoutes, createAssignmentRoutes, STAFF };
