/**
 * Health controller: turns the health service's answer into an HTTP response.
 *
 * A CONTROLLER only: reads the request, calls a service, sends the response.
 * No business rules here.
 *
 * Status code: 200 when everything works, 503 ("service unavailable") when the
 * database does not answer. Render watches this code: after repeated 503s it
 * marks the service unhealthy and restarts it.
 */

const { getHealth } = require('../services/health.service');

async function health(req, res) {
  const result = await getHealth();
  res.status(result.status === 'ok' ? 200 : 503).json(result);
}

module.exports = { health };
