/**
 * The HTTP part of the resource library (/api/resources) and of the resources for
 * one trainee (/api/users/:userId/resources, /api/trainee-resources) (Phase 5).
 * The rules are in services/resource.service.js and services/traineeResource.service.js.
 */

const resourceService = require('../services/resource.service');
const traineeResourceService = require('../services/traineeResource.service');
const { requestContext } = require('../services/audit.service');

const ctxOf = (req) => ({ ctx: requestContext(req) });

const resourceController = {
  /** GET /api/resources → 200 { items, total } */
  async list(req, res) {
    res.json(await resourceService.listResources(req.user));
  },
  /** POST /api/resources → 201 resource */
  async add(req, res) {
    res.status(201).json(await resourceService.addResourceLink(req.user, req.body, ctxOf(req)));
  },
  /** DELETE /api/resources/:id → 204 */
  async remove(req, res) {
    await resourceService.removeResource(req.user, req.params.id, ctxOf(req));
    res.status(204).end();
  },
};

const traineeResourceController = {
  /** GET /api/users/:userId/resources → 200 { trainee, items, permissions } */
  async listForTrainee(req, res) {
    res.json(await traineeResourceService.listTraineeResources(req.user, req.params.userId));
  },
  /** POST /api/users/:userId/resources → 201 resource */
  async add(req, res) {
    res.status(201).json(await traineeResourceService.addTraineeResource(req.user, req.params.userId, req.body, ctxOf(req)));
  },
  /** GET /api/trainee-resources → 200 { items, total, trainees } */
  async listManaged(req, res) {
    res.json(await traineeResourceService.listManagedTraineeResources(req.user, req.validQuery));
  },
  /** PATCH /api/trainee-resources/:id → 200 resource */
  async update(req, res) {
    res.json(await traineeResourceService.updateTraineeResource(req.user, req.params.id, req.body, ctxOf(req)));
  },
  /** POST /api/trainee-resources/:id/open → 200 resource */
  async open(req, res) {
    res.json(await traineeResourceService.markTraineeResourceOpened(req.user, req.params.id));
  },
  /** DELETE /api/trainee-resources/:id → 200 { id } */
  async remove(req, res) {
    res.json(await traineeResourceService.removeTraineeResource(req.user, req.params.id, ctxOf(req)));
  },
};

module.exports = { resourceController, traineeResourceController };
