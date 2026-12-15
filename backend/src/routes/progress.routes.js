/**
 * Phase 7 routes outside /users and /courses:
 *   /api/activities/:activityId/open | video-opened | progress | complete   the learner (an enrollment is the rule)
 *   /api/submissions, /api/submissions/:id, /api/submissions/:id/review      staff (the service checks each record)
 * The learner routes are open to every logged-in user: the service answers 403 NOT_ENROLLED for a
 * course nobody assigned them. Writes are rate limited per user (heartbeats come every few seconds).
 */

const { Router } = require('express');
const { ROLES } = require('../models/enums');
const { requireRole } = require('../middleware/requireRole');
const { validate } = require('../middleware/validate');
const v = require('../validators/progress.validators');
const { progressController: c } = require('../controllers/progress.controller');

const STAFF = [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER];

/** Mounted at /activities. */
function createActivityRoutes({ auth, limits }) {
  const router = Router();
  router.use(auth, limits.learningWrites);
  router.post('/:activityId/open', c.openActivity);
  router.post('/:activityId/video-opened', c.videoOpened);
  router.post('/:activityId/progress', validate({ body: v.videoProgressBody }), c.videoProgress);
  router.post('/:activityId/complete', validate({ body: v.completeBody }), c.complete);
  return router;
}

/** Mounted at /submissions. */
function createSubmissionRoutes({ auth }) {
  const router = Router();
  router.use(auth);
  router.get('/', requireRole(STAFF, 'You cannot see submissions.'), validate({ query: v.submissionListQuery }), c.submissions);
  router.get('/:id', c.submission);
  router.post('/:id/review', validate({ body: v.reviewBody }), c.review);
  return router;
}

module.exports = { createActivityRoutes, createSubmissionRoutes };
