/**
 * File storage in the server's memory: for tests and for development without
 * B2 keys. It behaves like B2 for the rest of the code:
 *   - upload and download "signed URLs" point at /api/dev-storage/<token> on this server;
 *     the token is signed (HMAC) and expires, like an B2 signed URL;
 *   - an upload must have the signed content type and exact size, or it is refused (403).
 * The files disappear when the server stops. Never used in production (config/env.js).
 */

const crypto = require('node:crypto');
const express = require('express');
const { contentDisposition } = require('./disposition');

function createMemoryStorage() {
  const objects = new Map(); // key → { bytes: Buffer, contentType }
  const secret = crypto.randomBytes(32); // new for every server start, like the stored files

  const sign = (payload) => {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    return `${body}.${crypto.createHmac('sha256', secret).update(body).digest('base64url')}`;
  };
  /** The payload of a valid, unexpired token, or null. */
  const verify = (token) => {
    const [body, signature] = String(token).split('.');
    if (!body || !signature) return null;
    const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url');
    if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return payload.exp > Date.now() ? payload : null;
  };
  const urlOf = (baseUrl, token) => `${baseUrl}/api/dev-storage/${token}`;
  const denied = (res) => res.status(403).type('text/plain').send('This storage link is not valid or has expired.');

  /** The routes the "signed URLs" point at. Mounted by app.js before the JSON parser (the body is raw bytes). */
  function createRoutes() {
    const router = express.Router();
    // 250 MB: more than the largest kind (videos, 200 MB); the token holds the exact size.
    router.put('/:token', express.raw({ type: () => true, limit: '250mb' }), (req, res) => {
      const grant = verify(req.params.token);
      if (!grant || grant.op !== 'put') return denied(res);
      const contentType = req.get('content-type') ?? '';
      const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      // As B2 does with signed headers: another type or size than the signed one is refused.
      if (contentType !== grant.contentType || bytes.length !== grant.size) return denied(res);
      objects.set(grant.key, { bytes, contentType });
      return res.status(200).end();
    });
    router.get('/:token', (req, res) => {
      const grant = verify(req.params.token);
      const object = grant && grant.op === 'get' ? objects.get(grant.key) : null;
      if (!object) return denied(res);
      res.set('Content-Type', grant.contentType ?? object.contentType);
      res.set('Content-Disposition', grant.disposition);
      return res.send(object.bytes);
    });
    return router;
  }

  return {
    name: 'memory',
    createRoutes,

    async presignUpload({ key, mimeType, size, expiresIn, baseUrl }) {
      return urlOf(baseUrl, sign({ op: 'put', key, contentType: mimeType, size, exp: Date.now() + expiresIn * 1000 }));
    },
    async presignDownload({ key, fileName, mimeType, download, expiresIn, baseUrl }) {
      return urlOf(baseUrl, sign({ op: 'get', key, contentType: mimeType, disposition: contentDisposition(fileName, download), exp: Date.now() + expiresIn * 1000 }));
    },
    async head(key) {
      const object = objects.get(key);
      return object ? { size: object.bytes.length, contentType: object.contentType } : null;
    },
    async readStart(key, length) {
      return objects.get(key)?.bytes.subarray(0, length) ?? Buffer.alloc(0);
    },
    async remove(key) {
      objects.delete(key);
    },
    async copy(fromKey, toKey) {
      const object = objects.get(fromKey);
      if (object) objects.set(toKey, { ...object });
    },
    /** Tests only: put bytes straight into the store, and see what is stored. */
    _put(key, bytes, contentType = 'application/octet-stream') {
      objects.set(key, { bytes: Buffer.from(bytes), contentType });
    },
    _has: (key) => objects.has(key),
    _size: () => objects.size,
  };
}

module.exports = { createMemoryStorage };
