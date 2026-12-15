/**
 * GET /api/health with a real (in-memory) MongoDB.
 *
 * Supertest sends HTTP requests straight to the Express app, without opening
 * a network port: request(app).get('/api/health').
 */

const request = require('supertest');
const { createApp } = require('../src/app');
const { startTestDb, stopTestDb } = require('./helpers/testDb');
const { disconnectDb } = require('../src/config/db');

describe('GET /api/health', () => {
  const app = createApp();

  beforeAll(startTestDb);
  afterAll(stopTestDb);

  test('answers 200 with database "connected" when MongoDB answers', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', database: 'connected' });
    expect(typeof res.body.uptimeSeconds).toBe('number');
    expect(new Date(res.body.time).toString()).not.toBe('Invalid Date');
  });

  test('sends the security headers and a request id', async () => {
    const res = await request(app).get('/api/health');

    // helmet
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['content-security-policy']).toBeDefined();
    // Express is not announced.
    expect(res.headers['x-powered-by']).toBeUndefined();
    // pino-http request id (a UUID)
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  test('answers 503 with database "disconnected" when MongoDB is gone', async () => {
    await disconnectDb();

    const res = await request(app).get('/api/health');

    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ status: 'degraded', database: 'disconnected' });
  });
});
