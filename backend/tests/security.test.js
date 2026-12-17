/**
 * The security middleware of Phase 0: originCheck (CSRF), proxyGuard
 * (production proxy secret) and "no CORS".
 *
 * No database is needed: these requests are refused, or reach the 404
 * handler, before any database work.
 */

const request = require('supertest');
const { createApp } = require('../src/app');
const { env } = require('../src/config/env');

const APP_ORIGIN = 'http://localhost:5173';

describe('originCheck (CSRF protection)', () => {
  const app = createApp();

  test('refuses a POST from another website', async () => {
    const res = await request(app).post('/api/anything').set('Origin', 'https://evil.example').send({});

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ORIGIN_NOT_ALLOWED');
  });

  test('refuses a POST with Origin "null" (sandboxed pages, local files)', async () => {
    const res = await request(app).post('/api/anything').set('Origin', 'null').send({});
    expect(res.status).toBe(403);
  });

  test('refuses a DELETE that the browser marks as cross-site, even without Origin', async () => {
    const res = await request(app).delete('/api/anything').set('Sec-Fetch-Site', 'cross-site');
    expect(res.status).toBe(403);
  });

  test('lets a POST from the SkillForge app through (it reaches the 404 handler)', async () => {
    const res = await request(app).post('/api/anything').set('Origin', APP_ORIGIN).send({});
    expect(res.status).toBe(404);
  });

  test('lets a POST with no Origin through (Postman, curl: not a browser page)', async () => {
    const res = await request(app).post('/api/anything').send({});
    expect(res.status).toBe(404);
  });

  test('never checks GET requests', async () => {
    const res = await request(app).get('/api/anything').set('Origin', 'https://evil.example');
    expect(res.status).toBe(404);
  });
});

describe('proxyGuard (production only)', () => {
  const SECRET = 'a'.repeat(64);
  // The same app, but with production settings.
  const productionApp = createApp({ config: { ...env, isProduction: true, PROXY_SECRET: SECRET } });

  test('refuses a production request without the proxy secret', async () => {
    const res = await request(productionApp).get('/api/anything');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  test('refuses a wrong proxy secret', async () => {
    const res = await request(productionApp).get('/api/anything').set('X-Proxy-Secret', 'b'.repeat(64));
    expect(res.status).toBe(403);
  });

  test('lets a request with the right secret through (it reaches the 404 handler)', async () => {
    const res = await request(productionApp).get('/api/anything').set('X-Proxy-Secret', SECRET);
    expect(res.status).toBe(404);
  });

  test('lets Render call GET /api/health without the secret', async () => {
    const res = await request(productionApp).get('/api/health');
    // 503: no database in this test file, but NOT refused (403) by the guard.
    expect(res.status).toBe(503);
  });

  test('does not exempt other methods on /api/health', async () => {
    const res = await request(productionApp).post('/api/health').set('Origin', APP_ORIGIN);
    expect(res.status).toBe(403);
  });

  test('does nothing in development (no secret needed)', async () => {
    const res = await request(createApp()).get('/api/anything');
    expect(res.status).toBe(404);
  });
});

describe('No CORS', () => {
  test('never sends Access-Control-Allow-Origin, so other sites cannot read answers', async () => {
    const res = await request(createApp()).get('/api/health').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });
});

describe('originCheck with SERVE_CLIENT=true (one server for the website and the API)', () => {
  const express = require('express');
  const { originCheck } = require('../src/middleware/originCheck');
  const { errorHandler } = require('../src/middleware/errorHandler');

  function appWith(options) {
    const app = express();
    app.use(originCheck(options));
    app.post('/api/thing', (req, res) => res.status(204).end());
    app.use(errorHandler);
    return app;
  }
  const HOST = 'skill-forge-oobq.onrender.com';

  test('accepts a POST from the server\'s own https address even when APP_ORIGIN is another address', async () => {
    const app = appWith({ appOrigin: 'https://old-address.onrender.com', serveClient: true, isProduction: true });
    const res = await request(app).post('/api/thing').set('Host', HOST).set('Origin', `https://${HOST}`);
    expect(res.status).toBe(204);
  });

  test('still refuses another website', async () => {
    const app = appWith({ appOrigin: 'https://old-address.onrender.com', serveClient: true, isProduction: true });
    const res = await request(app).post('/api/thing').set('Host', HOST).set('Origin', 'https://evil.example');
    expect(res.status).toBe(403);
  });

  test('refuses plain http for the own address in production', async () => {
    const app = appWith({ appOrigin: 'https://old-address.onrender.com', serveClient: true, isProduction: true });
    const res = await request(app).post('/api/thing').set('Host', HOST).set('Origin', `http://${HOST}`);
    expect(res.status).toBe(403);
  });

  test('without SERVE_CLIENT only APP_ORIGIN is accepted (the Pages proxy setup)', async () => {
    const app = appWith({ appOrigin: 'https://old-address.onrender.com', serveClient: false, isProduction: true });
    const res = await request(app).post('/api/thing').set('Host', HOST).set('Origin', `https://${HOST}`);
    expect(res.status).toBe(403);
  });
});
