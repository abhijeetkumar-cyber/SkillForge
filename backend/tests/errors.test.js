/**
 * The error format: every error answer is
 *   { "error": { "code", "message", "field" } }
 * and unexpected errors never show internal details.
 */

const express = require('express');
const request = require('supertest');
const { createApp } = require('../src/app');
const { errorHandler } = require('../src/middleware/errorHandler');
const { ApiError } = require('../src/utils/ApiError');

describe('the API error format', () => {
  const app = createApp();

  test('an unknown route answers 404 NOT_FOUND as JSON', async () => {
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'There is no GET /api/does-not-exist endpoint.', field: null },
    });
  });

  test('broken JSON answers 400 INVALID_JSON', async () => {
    const res = await request(app).post('/api/anything').set('Content-Type', 'application/json').send('{"email": ');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  test('a body over 100 KB answers 413 PAYLOAD_TOO_LARGE', async () => {
    const res = await request(app)
      .post('/api/anything')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ text: 'x'.repeat(110 * 1024) }));

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('errorHandler', () => {
  // A small app with routes that throw, to test the handler on its own.
  const app = express();
  app.get('/api-error', () => {
    throw new ApiError({ status: 409, code: 'INVITE_EXISTS', message: 'This email already has a pending invite.', field: 'email' });
  });
  app.get('/crash', async () => {
    // An async route: Express 5 catches the rejected promise by itself.
    throw new Error('connection string mongodb+srv://user:secret@host failed');
  });
  app.get('/duplicate', () => {
    const error = new Error('E11000 duplicate key error collection: users index: email_1 dup key: { email: "ana@example.com" }');
    error.code = 11000;
    error.keyPattern = { email: 1 };
    error.keyValue = { email: 'ana@example.com' };
    throw error;
  });
  app.get('/bad-id', () => {
    const error = new Error('Cast to ObjectId failed for value "abc"');
    error.name = 'CastError';
    throw error;
  });
  app.use(errorHandler);

  test('keeps the status, code, message and field of an ApiError', async () => {
    const res = await request(app).get('/api-error');

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: { code: 'INVITE_EXISTS', message: 'This email already has a pending invite.', field: 'email' } });
  });

  test('hides the details of an unexpected error', async () => {
    const res = await request(app).get('/crash');

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    // Nothing from the real error message or the stack reaches the browser.
    expect(JSON.stringify(res.body)).not.toMatch(/secret|mongodb|stack|at /);
  });

  test('turns a duplicate key into 409 DUPLICATE with the field, but not the value', async () => {
    const res = await request(app).get('/duplicate');

    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: 'DUPLICATE', field: 'email' });
    expect(JSON.stringify(res.body)).not.toContain('ana@example.com');
  });

  test('turns a badly formed id into 404 NOT_FOUND', async () => {
    const res = await request(app).get('/bad-id');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
