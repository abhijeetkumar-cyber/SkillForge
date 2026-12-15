/**
 * Health routes. Mounted at /api/health by routes/index.js.
 *
 * A ROUTE file is the URL table of one area: which method and path call which
 * controller, and (from Phase 2) which middleware runs first, such as
 * `authenticate` or `requireRole('admin')`.
 *
 * GET /api/health is public: no login, and no proxy secret in production, so
 * Render can call it directly. It shows no private data.
 */

const { Router } = require('express');
const { health } = require('../controllers/health.controller');

const router = Router();

// GET /api/health → { status, database, uptimeSeconds, time }
router.get('/', health);

module.exports = router;
