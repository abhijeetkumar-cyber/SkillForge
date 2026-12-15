/**
 * /api/users/* (Phase 3): the pickers, trainer assignment and trainer history.
 * Phase 6: assignable courses, enrollments and the learning path of a trainee, and /me/learning-path.
 * Phase 7: /me/learning-home, /me/submissions, the profile, locked assessments and extra attempts.
 */

const { Router } = require('express');
const { ROLES } = require('../models/enums');
const { requireRole } = require('../middleware/requireRole');
const { validate } = require('../middleware/validate');
const { userPickerQuery, assignTrainerBody } = require('../validators/user.validators');
const { userController } = require('../controllers/user.controller');
const { assignBody, pathBody } = require('../validators/learning.validators');
const { learningController: learning } = require('../controllers/learning.controller');
const { progressController: progress } = require('../controllers/progress.controller');
const { reportController } = require('../controllers/report.controller');
const { grantBody } = require('../validators/progress.validators');

function createUserRoutes({ auth }) {
  const router = Router();

  // The role rule depends on the list asked for (trainers or managers), so the controller checks it.
  router.get('/', auth, validate({ query: userPickerQuery }), userController.listOptions);
  // Phase 6. "me" first, so it never reaches the /:userId routes.
  router.get('/me/learning-path', auth, learning.myPath);
  router.get('/me/learning-home', auth, progress.learningHome);
  router.get('/me/submissions', auth, progress.mySubmissions);
  router.get('/:userId/profile', auth, progress.profile);
  // Phase 8: the profile's Activity tab (the person, or staff who can see them).
  router.get('/:userId/activity', auth, reportController.traineeActivity);
  const attemptStaff = requireRole([ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only staff can see locked assessments.');
  router.get('/:userId/locked-assessments', auth, attemptStaff, progress.lockedAssessments);
  router.post(
    '/:userId/assessments/:activityId/attempts',
    auth,
    requireRole([ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only staff can give another attempt.'),
    validate({ body: grantBody }),
    progress.grantAttempt,
  );
  const assigners = requireRole([ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only an admin or a trainee’s manager or trainer can assign courses.');
  router.get('/:userId/assignable-courses', auth, assigners, learning.assignableCourses);
  router.post('/:userId/enrollments', auth, assigners, validate({ body: assignBody }), learning.assignCourse);
  const pathStaff = requireRole([ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only staff manage learning paths.');
  router.get('/:userId/learning-path', auth, pathStaff, learning.traineePath);
  router.put('/:userId/learning-path/draft', auth, pathStaff, validate({ body: pathBody }), learning.saveDraft);
  router.post('/:userId/learning-path/publish', auth, pathStaff, learning.publish);
  router.delete('/:userId/learning-path/draft', auth, pathStaff, learning.discardDraft);
  router.patch(
    '/:userId/trainer',
    auth,
    requireRole([ROLES.MANAGER, ROLES.ADMIN], 'Only the trainee’s manager or an admin can choose the trainer.'),
    validate({ body: assignTrainerBody }),
    userController.assignTrainer,
  );
  router.get(
    '/:userId/trainer-history',
    auth,
    requireRole([ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only staff can see the trainer history.'),
    userController.trainerHistory,
  );

  return router;
}

module.exports = { createUserRoutes };
