/**
 * The HTTP part of supervision, the workspace overview, reports, notifications and the
 * daily jobs (Phase 8). The rules are in services/supervision.service.js, workspace.service.js,
 * report.service.js, notification.service.js and jobs/.
 */

const supervision = require('../services/supervision.service');
const workspace = require('../services/workspace.service');
const reports = require('../services/report.service');
const notifications = require('../services/notification.service');
const { runDailyJobs } = require('../jobs');
const { recordAudit, requestContext } = require('../services/audit.service');

const reportController = {
  /** GET /api/supervision → 200 { totals, items, upcomingDeadlines, filters } */
  async supervision(req, res) {
    res.json(await supervision.getSupervision(req.user, req.validQuery));
  },
  /** GET /api/users/:userId/activity → 200 { items } */
  async traineeActivity(req, res) {
    res.json(await supervision.getTraineeActivity(req.user, req.params.userId));
  },
  /** GET /api/trainer/overview → 200 the trainer's numbers */
  async trainerOverview(req, res) {
    res.json(await supervision.getTrainerOverview(req.user));
  },
  /** GET /api/workspace/overview → 200 the overview of the viewer's role */
  async workspaceOverview(req, res) {
    res.json(await workspace.getWorkspaceOverview(req.user));
  },
  /** GET /api/reports → 200 the report tables */
  async reports(req, res) {
    res.json(await reports.getReports(req.user, req.validQuery));
  },

  // ----- Notifications -----
  /** GET /api/notifications → 200 { items, unreadCount, nextCursor } */
  async notifications(req, res) {
    res.json(await notifications.listNotifications(req.user, req.validQuery));
  },
  /** GET /api/notifications/unread-count → 200 { count } */
  async unreadCount(req, res) {
    res.json(await notifications.unreadCount(req.user));
  },
  /** POST /api/notifications/:id/read → 200 the notification */
  async markRead(req, res) {
    res.json(await notifications.markRead(req.user, req.params.id));
  },
  /** POST /api/notifications/read-all → 200 { updated } */
  async markAllRead(req, res) {
    res.json(await notifications.markAllRead(req.user));
  },

  /** POST /api/admin/jobs/run → 200 the summary (reminders run at once, whatever the hour) */
  async runJobs(req, res) {
    const summary = await runDailyJobs({ force: true, logger: req.log });
    await recordAudit({ actor: req.user, action: 'jobs.run', target: { type: 'jobs', id: null }, changes: summary, ctx: requestContext(req) });
    res.json(summary);
  },
};

module.exports = { reportController };
