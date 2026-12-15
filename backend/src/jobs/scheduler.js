/**
 * Runs the daily jobs inside the API, every hour (Phase 8). server.js starts it when
 * env.jobsEnabled is true (JOBS_ENABLED is not "false"; never in tests).
 *
 * Why every hour and not once a day: the API restarts on each deploy, and a free Render service
 * sleeps. An hourly run catches up after a restart; the jobs never send anything twice.
 * The timers use unref(), so they never keep the process alive on their own.
 */

const { runDailyJobs } = require('./index');

const HOUR_MS = 60 * 60 * 1000;
const FIRST_RUN_DELAY_MS = 60 * 1000;

/** Starts the hourly run. Returns stop(), which clears the timers (the clean shutdown calls it). */
function startJobScheduler({ logger } = {}) {
  let running = false;
  const tick = async () => {
    // A slow run (many emails) is never started twice at the same time.
    if (running) return;
    running = true;
    try {
      await runDailyJobs({ logger });
    } finally {
      running = false;
    }
  };
  const first = setTimeout(tick, FIRST_RUN_DELAY_MS);
  const every = setInterval(tick, HOUR_MS);
  first.unref();
  every.unref();
  return () => {
    clearTimeout(first);
    clearInterval(every);
  };
}

module.exports = { startJobScheduler };
