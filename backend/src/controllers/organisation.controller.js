/**
 * The HTTP part of departments, teams, roles, settings, the staff lists and the
 * audit log (Phase 3). The rules are in the matching services.
 */

const organisationService = require('../services/organisation.service');
const settingsService = require('../services/settings.service');
const staffService = require('../services/staff.service');
const { requestContext, listAuditLogs } = require('../services/audit.service');

const organisationController = {
  /** GET /api/departments → 200 [{ id, name }] */
  async listDepartments(req, res) {
    res.json(await organisationService.listDepartments());
  },

  /** GET /api/admin/departments → 200 { items } */
  async listDepartmentDetails(req, res) {
    res.json(await organisationService.listDepartmentDetails());
  },

  /** POST /api/admin/departments → 201 department */
  async createDepartment(req, res) {
    res.status(201).json(await organisationService.createDepartment(req.user, req.body, { ctx: requestContext(req) }));
  },

  /** PATCH /api/admin/departments/:id → 200 department */
  async updateDepartment(req, res) {
    res.json(await organisationService.updateDepartment(req.user, req.params.id, req.body, { ctx: requestContext(req) }));
  },

  /** DELETE /api/admin/departments/:id → 200 { id } */
  async deleteDepartment(req, res) {
    res.json(await organisationService.deleteDepartment(req.user, req.params.id, { ctx: requestContext(req) }));
  },

  /** GET /api/admin/teams → 200 { items, unassigned } */
  async listTeams(req, res) {
    res.json(await organisationService.listTeams());
  },

  /** GET /api/admin/roles → 200 { items } */
  async listRoles(req, res) {
    res.json(await organisationService.listRoles());
  },

  /** GET /api/settings → 200 settings */
  async getSettings(req, res) {
    res.json(await settingsService.getSettings());
  },

  /** PATCH /api/settings → 200 settings */
  async updateSettings(req, res) {
    res.json(await settingsService.updateSettings(req.user, req.body, { ctx: requestContext(req) }));
  },

  /** GET /api/workspace/staff?role= → 200 { items, total } */
  async listStaff(req, res) {
    res.json(await staffService.listStaff(req.user, req.validQuery.role));
  },

  /** GET /api/admin/audit-logs → 200 { items, nextCursor } */
  async listAuditLogs(req, res) {
    res.json(await listAuditLogs(req.validQuery));
  },
};

module.exports = { organisationController };
