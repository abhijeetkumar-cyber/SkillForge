/**
 * Health service: is the API working, and can it reach the database?
 *
 * A SERVICE holds the logic. It never sees `req` or `res`, so tests (and
 * other code) can call it directly. The controller decides how to answer HTTP.
 */

const { pingDb } = require('../config/db');

async function getHealth() {
  const databaseOk = await pingDb();

  return {
    // 'ok' when everything works; 'degraded' when the API runs but the database does not answer.
    status: databaseOk ? 'ok' : 'degraded',
    database: databaseOk ? 'connected' : 'disconnected',
    // Seconds since this server process started. A small number after a deploy or a restart.
    uptimeSeconds: Math.round(process.uptime()),
    // The server's clock, in ISO 8601 (UTC).
    time: new Date().toISOString(),
  };
}

module.exports = { getHealth };
