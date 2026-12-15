/**
 * The HTTP part of /api/files and /api/storage (Phase 5). The rules are in services/file.service.js.
 */

const fileService = require('../services/file.service');

/** This server's own address, for the memory storage's links (B2 links do not use it). */
const baseUrlOf = (req) => `${req.protocol}://${req.get('host')}`;

const fileController = {
  /** POST /api/files/uploads → 201 { file, upload: { url, method, headers, expiresAt } } */
  async startUpload(req, res) {
    res.status(201).json(await fileService.startUpload(req.user, req.body, { baseUrl: baseUrlOf(req) }));
  },

  /** POST /api/files/uploads/:fileId/complete → 200 file */
  async completeUpload(req, res) {
    res.json(await fileService.completeUpload(req.user, req.params.fileId));
  },

  /** GET /api/files/:fileId/url?download=1 → 200 { url, file, expiresAt } */
  async url(req, res) {
    res.json(await fileService.getFileUrl(req.user, req.params.fileId, { download: req.validQuery.download, baseUrl: baseUrlOf(req) }));
  },

  /** DELETE /api/files/:fileId → 200 { id } */
  async remove(req, res) {
    res.json(await fileService.deleteFile(req.user, req.params.fileId));
  },

  /** GET /api/storage/status → 200 { connected, provider } */
  async status(req, res) {
    res.json(fileService.getStorageStatus());
  },
};

module.exports = { fileController };
