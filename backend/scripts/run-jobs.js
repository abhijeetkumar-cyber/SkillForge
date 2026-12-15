/**
 * npm run jobs: runs the daily jobs once (Phase 8) and exits.
 *
 * Use it from a Render Cron Job (then set JOBS_ENABLED=false on the web service), or by hand.
 * Reminders run at once (force), whatever the hour. Safe to run again: nothing is sent twice.
 */

const { env } = require('../src/config/env');
const { connectDb, disconnectDb } = require('../src/config/db');
const { syncAllIndexes } = require('../src/models');
const { runDailyJobs } = require('../src/jobs');

async function main() {
  const { host, name } = await connectDb(env.MONGODB_URI);
  console.log(`Connected to ${host} / ${name}`);
  // The reminder keys rely on the unique index of notifications.
  await syncAllIndexes();
  const summary = await runDailyJobs({ force: true });
  console.log(JSON.stringify(summary, null, 2));
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => disconnectDb());
