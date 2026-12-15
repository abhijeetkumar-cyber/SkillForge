/**
 * Dates for Phase 6 tests: "YYYY-MM-DD" days counted from today in the company's
 * time zone (the tests run with APP_TIMEZONE's default, Asia/Kolkata).
 */

const { env } = require('../../src/config/env');
const { todayText, endOfDay, startOfDay } = require('../../src/utils/dates');

/** Today plus n days as "YYYY-MM-DD" (n may be negative). */
function dayText(n = 0) {
  const [year, month, day] = todayText(env.APP_TIMEZONE).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + n)).toISOString().slice(0, 10);
}

/** The ISO time the API sends for a due date (the end of that day) and a start date (its start). */
const dueIso = (text) => endOfDay(text, env.APP_TIMEZONE).toISOString();
const startIso = (text) => startOfDay(text, env.APP_TIMEZONE).toISOString();

module.exports = { dayText, dueIso, startIso };
