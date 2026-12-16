/**
 * The entry point: `npm run dev` and `npm start` run this file.
 *
 * Steps:
 *   1. Read and check the environment (config/env.js runs when it is required;
 *      a wrong .env stops the server here with a clear list of problems).
 *   2. Connect to MongoDB Atlas and make sure every collection has its indexes.
 *   3. Build the Express app and start listening on PORT; start the hourly daily jobs
 *      (Phase 8) unless JOBS_ENABLED=false.
 *   4. On Ctrl+C (SIGINT) or a Render redeploy (SIGTERM), stop cleanly: finish
 *      the requests in progress, close the database connection, then exit.
 */

const { env } = require('./config/env');
const { logger } = require('./utils/logger');
const { connectDb, disconnectDb } = require('./config/db');
const { createApp } = require('./app');
const { syncAllIndexes } = require('./models');
const { refuseDemoAccounts } = require('./services/productionCheck.service');
const { startJobScheduler } = require('./jobs/scheduler');

async function main() {
  // 2. Database first: an API without its database cannot do anything useful.
  const { host, name } = await connectDb(env.MONGODB_URI);
  // Only the host and the database name are logged, never the connection string.
  logger.info({ host, database: name }, 'Connected to MongoDB');
  // The unique rules (one account per email, one employee id ...) live in indexes.
  await syncAllIndexes();
  logger.info('Database indexes are up to date');

  // Production only: never go live with the demo accounts and their public password.
  await refuseDemoAccounts(env);

  // 3. Start the HTTP server.
  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`SkillForge API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });
  // The reminders and clean-up (jobs/). Off in tests and when a cron job runs `npm run jobs`.
  const stopJobs = env.jobsEnabled ? startJobScheduler({ logger }) : () => {};
  if (env.jobsEnabled) logger.info('Daily jobs: every hour');

  // 4. Clean shutdown.
  let stopping = false;
  async function shutdown(signal) {
    // Ignore a second Ctrl+C while we are already stopping.
    if (stopping) return;
    stopping = true;
    stopJobs();
    logger.info(`${signal} received: stopping the server`);

    // If something hangs, exit anyway after 10 seconds. unref() lets the
    // process end earlier when everything closes in time.
    setTimeout(() => {
      logger.error('Shutdown took too long; exiting');
      process.exit(1);
    }, 10_000).unref();

    // Stop accepting new connections and wait for open requests to finish.
    server.close(async () => {
      await disconnectDb();
      logger.info('Stopped');
      process.exit(0);
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((error) => {
  // For example: MongoDB cannot be reached. The message has no credentials (see config/db.js).
  logger.fatal(error.message);
  process.exit(1);
});
