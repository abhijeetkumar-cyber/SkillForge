/**
 * The daily jobs in one call (Phase 8). Three ways to run them:
 *   - the scheduler inside the API (jobs/scheduler.js): every hour, when JOBS_ENABLED is not false
 *   - `npm run jobs` (scripts/run-jobs.js): once, for example from a Render Cron Job
 *   - POST /api/admin/jobs/run: once, by an admin (the Postman Notifications folder uses it)
 *
 * Every job is safe to run again: reminders have unique keys, and the clean-up only deletes
 * what is old enough. Reminders wait for REMINDER_HOUR on the company clock (APP_TIMEZONE),
 * so nobody gets an email at 01:00; `force: true` runs them at once.
 */

const { env } = require('../config/env');
const { REMINDER_HOUR } = require('../models/enums');
const { hourIn } = require('../utils/dates');
const { logger: appLogger } = require('../utils/logger');
const { runDueReminders } = require('./reminders');
const { cleanUpUploads, cleanUpInvites } = require('./cleanup');

/**
 * Runs every job once. Returns { ranAt, reminders: { dueSoon, overdue } | null (before the hour),
 * uploadsDeleted, invitesDeleted }. One failing job does not stop the others; its error is logged.
 */
async function runDailyJobs({ now = new Date(), force = false, logger = appLogger } = {}) {
  const summary = { ranAt: now.toISOString(), reminders: null, uploadsDeleted: 0, invitesDeleted: 0 };
  const step = async (name, run) => {
    try {
      return await run();
    } catch (error) {
      logger.error({ err: { message: error.message }, job: name }, 'A daily job failed');
      return null;
    }
  };
  if (force || hourIn(now, env.APP_TIMEZONE) >= REMINDER_HOUR) summary.reminders = await step('reminders', () => runDueReminders({ now }));
  summary.uploadsDeleted = (await step('uploads', () => cleanUpUploads({ now, logger }))) ?? 0;
  summary.invitesDeleted = (await step('invites', () => cleanUpInvites({ now }))) ?? 0;
  logger.info(summary, 'Daily jobs finished');
  return summary;
}

module.exports = { runDailyJobs };
