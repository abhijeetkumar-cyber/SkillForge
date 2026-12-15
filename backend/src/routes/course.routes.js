/**
 * /api/manage/courses/* (Phase 4): the course builder. Trainers (their own
 * courses) and admins (every course); other roles get 403. Another trainer's
 * course answers 404 (checked in the service).
 *
 * The mock documents modules, activities and materials at short addresses
 * (/manage/modules/:id ...), but every mock function also takes the course id:
 * a module lives inside its course's draft. So the addresses here carry the
 * course id too: /manage/courses/:courseId/modules/:moduleId and so on.
 */

const { Router } = require('express');
const { ROLES } = require('../models/enums');
const { requireRole } = require('../middleware/requireRole');
const { validate } = require('../middleware/validate');
const v = require('../validators/course.validators');
const { courseController: c } = require('../controllers/course.controller');

function createCourseRoutes({ auth }) {
  const router = Router();
  router.use(auth, requireRole([ROLES.ADMIN, ROLES.TRAINER], 'Only trainers and admins can manage courses.'));

  router.get('/', validate({ query: v.courseListQuery }), c.list);
  router.post('/', validate({ body: v.courseDetailsBody }), c.create);
  router.get('/:courseId', validate({ query: v.courseVersionQuery }), c.get);
  router.patch('/:courseId', validate({ body: v.courseDetailsBody }), c.update);
  router.delete('/:courseId', c.remove);
  router.post('/:courseId/duplicate', c.duplicate);
  router.put('/:courseId/thumbnail', validate({ body: v.thumbnailBody }), c.setThumbnail);
  router.post('/:courseId/publish', c.publish);
  router.delete('/:courseId/draft', c.discardDraft);
  router.post('/:courseId/status', validate({ body: v.courseStatusBody }), c.setStatus);

  router.post('/:courseId/modules', validate({ body: v.moduleBody }), c.addModule);
  router.patch('/:courseId/modules/:moduleId', validate({ body: v.moduleBody }), c.updateModule);
  router.delete('/:courseId/modules/:moduleId', c.deleteModule);
  router.post('/:courseId/modules/:moduleId/move', validate({ body: v.moveBody }), c.moveModule);
  router.post('/:courseId/modules/:moduleId/duplicate', c.duplicateModule);
  router.post('/:courseId/modules/:moduleId/activities', validate({ body: v.activityBody }), c.addActivity);

  router.patch('/:courseId/activities/:activityId', validate({ body: v.activityBody }), c.updateActivity);
  router.delete('/:courseId/activities/:activityId', c.deleteActivity);
  router.post('/:courseId/activities/:activityId/move', validate({ body: v.moveBody }), c.moveActivity);
  router.post('/:courseId/activities/:activityId/module', validate({ body: v.moveToModuleBody }), c.moveActivityToModule);
  router.post('/:courseId/activities/:activityId/materials', validate({ body: v.addMaterialBody }), c.addMaterial);

  router.patch('/:courseId/activities/:activityId/materials/:materialId', validate({ body: v.updateMaterialBody }), c.updateMaterial);
  router.delete('/:courseId/activities/:activityId/materials/:materialId', c.removeMaterial);
  router.post('/:courseId/activities/:activityId/materials/:materialId/move', validate({ body: v.moveBody }), c.moveMaterial);

  return router;
}

module.exports = { createCourseRoutes };
