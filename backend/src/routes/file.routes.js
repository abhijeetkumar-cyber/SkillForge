/**
 * /api/files/* and /api/storage/* (Phase 5): presigned uploads to B2, download links.
 * Every logged-in role may upload (staff for courses and resources; trainees hand in
 * work in Phase 7). Starting uploads is rate limited per user.
 */

const { Router } = require('express');
const { validate } = require('../middleware/validate');
const { uploadBody, fileUrlQuery } = require('../validators/file.validators');
const { fileController: c } = require('../controllers/file.controller');

function createFileRoutes({ auth, limits }) {
  const router = Router();
  router.use(auth);
  router.post('/uploads', limits.fileUpload, validate({ body: uploadBody }), c.startUpload);
  router.post('/uploads/:fileId/complete', c.completeUpload);
  router.get('/:fileId/url', validate({ query: fileUrlQuery }), c.url);
  router.delete('/:fileId', c.remove);
  return router;
}

function createStorageRoutes({ auth }) {
  const router = Router();
  router.get('/status', auth, c.status);
  return router;
}

module.exports = { createFileRoutes, createStorageRoutes };
