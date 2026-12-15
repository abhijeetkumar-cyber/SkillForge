/**
 * Phase 5:
 *   /api/resources                   the shared library (every logged-in role)
 *   /api/users/:userId/resources     the resources of one trainee
 *   /api/trainee-resources           change, open and remove them; the staff list
 */

const { Router } = require('express');
const { ROLES } = require('../models/enums');
const { requireRole } = require('../middleware/requireRole');
const { validate } = require('../middleware/validate');
const v = require('../validators/resource.validators');
const { resourceController: r, traineeResourceController: t } = require('../controllers/resource.controller');

function createResourceRoutes({ auth }) {
  const router = Router();
  router.use(auth);
  router.get('/', r.list);
  router.post('/', validate({ body: v.resourceLinkBody }), r.add);
  router.delete('/:id', r.remove);
  return router;
}

/** Mounted at /users/:userId/resources (mergeParams: the userId of the parent path). */
function createUserResourceRoutes({ auth }) {
  const router = Router({ mergeParams: true });
  router.use(auth);
  router.get('/', t.listForTrainee);
  router.post('/', validate({ body: v.traineeResourceBody }), t.add);
  return router;
}

function createTraineeResourceRoutes({ auth }) {
  const router = Router();
  router.use(auth);
  router.get('/', requireRole([ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only staff can see the resources of trainees.'), validate({ query: v.traineeResourceListQuery }), t.listManaged);
  router.patch('/:id', validate({ body: v.traineeResourceBody }), t.update);
  router.post('/:id/open', t.open);
  router.delete('/:id', t.remove);
  return router;
}

module.exports = { createResourceRoutes, createUserResourceRoutes, createTraineeResourceRoutes };
