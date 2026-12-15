/**
 * Test helpers for uploads (Phase 5): small files with the right first bytes,
 * and the three upload steps (start, PUT the bytes to the signed URL, complete).
 * In tests the storage is the memory store, so the signed URL points at this app.
 */

const request = require('supertest');

// The smallest files whose first bytes match their type.
const BYTES = {
  pdf: Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n'),
  png: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(24, 1)]),
  mp4: Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18]), Buffer.from('ftypmp42'), Buffer.alloc(32, 2)]),
  exe: Buffer.concat([Buffer.from('MZ'), Buffer.alloc(62, 3)]), // a Windows program
};

/** The path of an absolute URL (the memory store's links name this server). */
const pathOf = (url) => new URL(url).pathname + new URL(url).search;

/** Step 1: ask for an upload URL. Returns the supertest response. */
const startUpload = (agent, { kind, name, size, mimeType }) => agent.post('/api/files/uploads').send({ kind, name, size, mimeType });

/** Step 2: PUT the bytes to the signed URL, as the browser does (no cookie: the link itself is the permission). */
const putBytes = (app, upload, bytes, contentType = upload.headers['Content-Type']) =>
  request(app).put(pathOf(upload.url)).set('Content-Type', contentType).send(bytes);

/**
 * All three steps; returns the ready file { id, name, ... }.
 * Defaults: a small PDF called notes.pdf.
 */
async function uploadFile(app, agent, { kind = 'pdf', name = 'notes.pdf', bytes = BYTES.pdf, mimeType = 'application/pdf' } = {}) {
  const { body } = await startUpload(agent, { kind, name, size: bytes.length, mimeType }).expect(201);
  await putBytes(app, body.upload, bytes).expect(200);
  const { body: file } = await agent.post(`/api/files/uploads/${body.file.id}/complete`).expect(200);
  return file;
}

module.exports = { BYTES, pathOf, startUpload, putBytes, uploadFile };
