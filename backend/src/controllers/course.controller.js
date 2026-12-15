/**
 * The HTTP part of the course builder (/api/manage/courses/*, Phase 4).
 * The rules are in services/courseBuilder.service.js; every change answers with
 * the builder course, as the mock does.
 */

const builder = require('../services/courseBuilder.service');
const { requestContext } = require('../services/audit.service');

const ctxOf = (req) => ({ ctx: requestContext(req) });
const courseId = (req) => req.params.courseId;
const moduleId = (req) => req.params.moduleId;
const activityId = (req) => req.params.activityId;
const materialId = (req) => req.params.materialId;

const courseController = {
  // ---------- Courses ----------
  async list(req, res) {
    res.json(await builder.listManagedCourses(req.user, req.validQuery));
  },
  async get(req, res) {
    res.json(await builder.getCourseForEdit(req.user, courseId(req), req.validQuery));
  },
  async create(req, res) {
    res.status(201).json(await builder.createCourse(req.user, req.body, ctxOf(req)));
  },
  async duplicate(req, res) {
    res.status(201).json(await builder.duplicateCourse(req.user, courseId(req), ctxOf(req)));
  },
  async update(req, res) {
    res.json(await builder.updateCourse(req.user, courseId(req), req.body));
  },
  async setThumbnail(req, res) {
    res.json(await builder.setCourseThumbnail(req.user, courseId(req), req.body.fileId));
  },
  async publish(req, res) {
    res.json(await builder.publishCourse(req.user, courseId(req), ctxOf(req)));
  },
  async discardDraft(req, res) {
    res.json(await builder.discardDraft(req.user, courseId(req), ctxOf(req)));
  },
  async setStatus(req, res) {
    res.json(await builder.setCourseStatus(req.user, courseId(req), req.body.status, ctxOf(req)));
  },
  async remove(req, res) {
    res.json(await builder.deleteCourse(req.user, courseId(req), ctxOf(req)));
  },

  // ---------- Modules ----------
  async addModule(req, res) {
    res.status(201).json(await builder.addModule(req.user, courseId(req), req.body));
  },
  async updateModule(req, res) {
    res.json(await builder.updateModule(req.user, courseId(req), moduleId(req), req.body));
  },
  async deleteModule(req, res) {
    res.json(await builder.deleteModule(req.user, courseId(req), moduleId(req)));
  },
  async moveModule(req, res) {
    res.json(await builder.moveModule(req.user, courseId(req), moduleId(req), req.body.direction));
  },
  async duplicateModule(req, res) {
    res.status(201).json(await builder.duplicateModule(req.user, courseId(req), moduleId(req)));
  },

  // ---------- Activities ----------
  async addActivity(req, res) {
    res.status(201).json(await builder.addActivity(req.user, courseId(req), moduleId(req), req.body));
  },
  async updateActivity(req, res) {
    res.json(await builder.updateActivity(req.user, courseId(req), activityId(req), req.body));
  },
  async deleteActivity(req, res) {
    res.json(await builder.deleteActivity(req.user, courseId(req), activityId(req)));
  },
  async moveActivity(req, res) {
    res.json(await builder.moveActivity(req.user, courseId(req), activityId(req), req.body.direction));
  },
  async moveActivityToModule(req, res) {
    res.json(await builder.moveActivityToModule(req.user, courseId(req), activityId(req), req.body.moduleId));
  },

  // ---------- Materials ----------
  async addMaterial(req, res) {
    res.status(201).json(await builder.addMaterial(req.user, courseId(req), activityId(req), req.body));
  },
  async updateMaterial(req, res) {
    res.json(await builder.updateMaterial(req.user, courseId(req), activityId(req), materialId(req), req.body));
  },
  async moveMaterial(req, res) {
    res.json(await builder.moveMaterial(req.user, courseId(req), activityId(req), materialId(req), req.body.direction));
  },
  async removeMaterial(req, res) {
    res.json(await builder.removeMaterial(req.user, courseId(req), activityId(req), materialId(req)));
  },
};

module.exports = { courseController };
