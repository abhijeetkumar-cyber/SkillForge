/**
 * The HTTP part of course learning, submissions and reviews, extra attempts, the trainee
 * dashboard and profiles (Phase 7). The rules are in services/courseLearning.service.js,
 * submission.service.js, attempts.service.js, learnerHome.service.js and profile.service.js.
 */

const learning = require('../services/courseLearning.service');
const submissions = require('../services/submission.service');
const attempts = require('../services/attempts.service');
const home = require('../services/learnerHome.service');
const profiles = require('../services/profile.service');
const { requestContext } = require('../services/audit.service');

const ctxOf = (req) => ({ ctx: requestContext(req) });

const progressController = {
  // ----- Course learning -----
  /** GET /api/courses/:courseId/learning → 200 the learning state */
  async courseLearning(req, res) {
    res.json(await learning.getCourseLearning(req.user, req.params.courseId));
  },
  /** POST /api/courses/:courseId/progress/reset → 200 the learning state (never in production) */
  async resetProgress(req, res) {
    res.json(await learning.resetCourseProgress(req.user, req.params.courseId));
  },
  /** POST /api/activities/:activityId/open → 200 the activity */
  async openActivity(req, res) {
    res.json(await learning.openActivity(req.user, req.params.activityId));
  },
  /** POST /api/activities/:activityId/video-opened → 200 { videoOpened: true } */
  async videoOpened(req, res) {
    res.json(await learning.markVideoOpened(req.user, req.params.activityId));
  },
  /** POST /api/activities/:activityId/progress → 200 { watchedSeconds, neededSeconds, durationSeconds } */
  async videoProgress(req, res) {
    res.json(await learning.recordVideoProgress(req.user, req.params.activityId, req.body));
  },
  /** POST /api/activities/:activityId/complete → 200 the result */
  async complete(req, res) {
    res.json(await learning.completeActivity(req.user, req.params.activityId, req.body));
  },

  // ----- Submissions and reviews -----
  /** GET /api/submissions → 200 { items, summary } */
  async submissions(req, res) {
    res.json(await submissions.listSubmissions(req.user, req.validQuery));
  },
  /** GET /api/users/me/submissions → 200 { items } */
  async mySubmissions(req, res) {
    res.json(await submissions.listMySubmissions(req.user));
  },
  /** GET /api/submissions/:id → 200 the submission */
  async submission(req, res) {
    res.json(await submissions.getSubmission(req.user, req.params.id));
  },
  /** POST /api/submissions/:id/review → 200 the submission */
  async review(req, res) {
    res.json(await submissions.reviewSubmission(req.user, req.params.id, req.body, ctxOf(req)));
  },

  // ----- Extra attempts -----
  /** GET /api/users/:userId/locked-assessments → 200 { items } */
  async lockedAssessments(req, res) {
    res.json(await attempts.listLockedAssessments(req.user, req.params.userId));
  },
  /** POST /api/users/:userId/assessments/:activityId/attempts → 201 { activityId, max, left, grantedBy } */
  async grantAttempt(req, res) {
    res.status(201).json(await attempts.grantExtraAttempt(req.user, req.params.userId, req.params.activityId, req.body, ctxOf(req)));
  },

  // ----- Dashboard and profile -----
  /** GET /api/users/me/learning-home → 200 the trainee dashboard */
  async learningHome(req, res) {
    res.json(await home.getMyLearningHome(req.user));
  },
  /** GET /api/users/:userId/profile → 200 { user, summary, enrollments, certificates, permissions } */
  async profile(req, res) {
    res.json(await profiles.getUserProfile(req.user, req.params.userId));
  },
};

module.exports = { progressController };
