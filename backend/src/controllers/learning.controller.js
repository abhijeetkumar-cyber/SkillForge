/**
 * The HTTP part of course assignments, learning paths, the learner catalogue and the
 * workspace catalogue (Phase 6). The rules are in services/enrollment.service.js,
 * learningPath.service.js, catalogue.service.js and workspace.service.js.
 */

const enrollmentService = require('../services/enrollment.service');
const pathService = require('../services/learningPath.service');
const catalogueService = require('../services/catalogue.service');
const workspaceService = require('../services/workspace.service');
const { requestContext } = require('../services/audit.service');

const ctxOf = (req) => ({ ctx: requestContext(req) });

const learningController = {
  // ----- Assignments -----
  /** GET /api/users/:userId/assignable-courses → 200 { trainee, items } */
  async assignableCourses(req, res) {
    res.json(await enrollmentService.listAssignableCourses(req.user, req.params.userId));
  },
  /** POST /api/users/:userId/enrollments → 201 enrollment */
  async assignCourse(req, res) {
    res.status(201).json(await enrollmentService.assignCourse(req.user, req.params.userId, req.body, ctxOf(req)));
  },
  /** GET /api/assignable-trainees → 200 { items, departments } */
  async assignableTrainees(req, res) {
    res.json(await enrollmentService.listAssignableTrainees(req.user));
  },
  /** POST /api/enrollments/bulk → 201 { course, assigned, skipped } */
  async assignBulk(req, res) {
    res.status(201).json(await enrollmentService.assignCourseToTrainees(req.user, req.body, ctxOf(req)));
  },
  /** POST /api/groups/:id/assignments → 201 { assigned, skipped } */
  async assignGroup(req, res) {
    res.status(201).json(await enrollmentService.assignCoursesToGroup(req.user, req.params.id, req.body, ctxOf(req)));
  },
  /** GET /api/courses/:courseId/assignments → 200 { course, items, summary } */
  async courseAssignments(req, res) {
    res.json(await enrollmentService.listCourseAssignments(req.user, req.params.courseId));
  },
  /** GET /api/assignments → 200 { items, summary, filters } */
  async assignments(req, res) {
    res.json(await enrollmentService.listAssignments(req.user, req.validQuery));
  },

  // ----- Learning paths -----
  /** GET /api/learning-paths → 200 { items } */
  async paths(req, res) {
    res.json(await pathService.listPaths(req.user, req.validQuery));
  },
  /** GET /api/path-templates → 200 { items } */
  async templates(req, res) {
    res.json(await pathService.listPathTemplates());
  },
  /** GET /api/users/me/learning-path → 200 the path state */
  async myPath(req, res) {
    res.json(await pathService.getMyPath(req.user));
  },
  /** GET /api/users/:userId/learning-path → 200 the editor view */
  async traineePath(req, res) {
    res.json(await pathService.getTraineePath(req.user, req.params.userId));
  },
  /** PUT /api/users/:userId/learning-path/draft → 200 the editor view */
  async saveDraft(req, res) {
    res.json(await pathService.savePathDraft(req.user, req.params.userId, req.body));
  },
  /** POST /api/users/:userId/learning-path/publish → 200 the editor view (new courses: one email to the trainee) */
  async publish(req, res) {
    const { view, created, trainee } = await pathService.publishPath(req.user, req.params.userId, ctxOf(req));
    enrollmentService.notifyNewCourses(req.user, created.map((item) => ({ ...item, trainee })));
    res.json(view);
  },
  /** DELETE /api/users/:userId/learning-path/draft → 200 the editor view */
  async discardDraft(req, res) {
    res.json(await pathService.discardPathDraft(req.user, req.params.userId));
  },

  // ----- Catalogues -----
  /** GET /api/courses → 200 { items, summary } */
  async catalogue(req, res) {
    res.json(await catalogueService.getCourseCatalog(req.user));
  },
  /** GET /api/courses/:courseId → 200 { course, chapters, enrollment, certificate, permissions } */
  async courseDetails(req, res) {
    res.json(await catalogueService.getCourseDetails(req.user, req.params.courseId));
  },
  /** GET /api/workspace/catalogue → 200 { items, total, categories } */
  async workspaceCatalogue(req, res) {
    res.json(await workspaceService.listCatalogue(req.user, req.validQuery));
  },
  /** GET /api/workspace/trainees/:userId → 200 { person, groups, path, courses, permissions } */
  async traineeWorkspace(req, res) {
    res.json(await workspaceService.getTraineeWorkspaceInfo(req.user, req.params.userId));
  },
};

module.exports = { learningController };
