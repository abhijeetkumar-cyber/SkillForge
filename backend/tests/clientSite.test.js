/**
 * SERVE_CLIENT=true (ADR-013): one server gives the website and the API, without the Cloudflare proxy.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const request = require('supertest');
const { createApp } = require('../src/app');
const { env, loadEnv } = require('../src/config/env');
const { clientSite } = require('../src/middleware/clientSite');
const { proxyGuard } = require('../src/middleware/proxyGuard');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, PASSWORD } = require('./helpers/factories');

const ORIGIN = 'https://skillforge.onrender.com';
let dist;
let app;

beforeAll(async () => {
  await startTestDb();
  await clearTestDb();
  // A small build with the real header rules.
  dist = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-dist-'));
  fs.mkdirSync(path.join(dist, 'assets'));
  fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>SkillForge</title>');
  fs.writeFileSync(path.join(dist, 'assets', 'app-1.js'), 'console.log(1)');
  fs.writeFileSync(path.join(dist, '.secret'), 'hidden');
  fs.copyFileSync(path.join(__dirname, '..', '..', 'client', 'public', '_headers'), path.join(dist, '_headers'));
  app = createApp({ config: { ...env, isProduction: true, serveClient: true, APP_ORIGIN: ORIGIN }, clientDist: dist });
});
afterAll(async () => {
  fs.rmSync(dist, { recursive: true, force: true });
  await stopTestDb();
});

describe('the website', () => {
  test('/ and every page address give index.html with the security headers', async () => {
    for (const address of ['/', '/login', '/workspace/users', '/reset-password/abc']) {
      const res = await request(app).get(address).expect(200).expect('Content-Type', /html/);
      expect(res.text).toContain('<title>SkillForge</title>');
      expect(res.headers['content-security-policy']).toContain("frame-src https://www.youtube-nocookie.com");
      expect(res.headers['content-security-policy']).toContain("script-src 'self';");
      expect(res.headers['x-frame-options']).toBe('DENY');
      expect(res.headers['strict-transport-security']).toContain('max-age=31536000');
      expect(res.headers['cache-control']).toBe('no-cache');
    }
  });

  test('a built file is kept for a year; a missing, hidden or settings file is 404', async () => {
    const file = await request(app).get('/assets/app-1.js').expect(200).expect('Content-Type', /javascript/);
    expect(file.headers['cache-control']).toContain('immutable');
    for (const address of ['/assets/old-9.js', '/nothing.png', '/_headers', '/.secret', '/..%2f..%2fpackage.json', '/assets/..%2f..%2f.env']) {
      const res = await request(app).get(address);
      expect([address, res.status >= 400, /hidden|"dependencies"/.test(res.text), res.headers['cache-control']]).toEqual([address, true, false, 'no-store']);
    }
  });

  test('a missing build stops the start', () => {
    expect(() => clientSite({ dist: path.join(dist, 'nowhere') })).toThrow(/Build the website first/);
  });
});

describe('the API on the same address', () => {
  test('log in, stay logged in, log out, without a proxy secret', async () => {
    const org = await makeOrg();
    const agent = request.agent(app);
    const login = await agent.post('/api/auth/login').set('Origin', ORIGIN).send({ email: org.trainee.email, password: PASSWORD }).expect(200);
    const cookie = login.headers['set-cookie'][0];
    for (const part of [/Secure/, /HttpOnly/, /SameSite=Lax/]) expect(cookie).toMatch(part);
    // supertest speaks http, so the Secure cookie is sent by hand.
    const session = cookie.split(';')[0];
    await request(app).get('/api/auth/me').set('Cookie', session).expect(200);
    await request(app).post('/api/auth/logout').set('Cookie', session).set('Origin', ORIGIN).expect(204);
    await request(app).get('/api/auth/me').set('Cookie', session).expect(401);
  });

  test('another website is still refused, and an unknown /api address is JSON, not a page', async () => {
    await request(app).post('/api/auth/login').set('Origin', 'https://evil.example').send({}).expect(403);
    const res = await request(app).get('/api/nothing').expect(404).expect('Content-Type', /json/);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  test('the visitor address comes from the Render edge, never from X-SF-Client-IP', () => {
    const ipOf = (headers) => {
      const req = { method: 'GET', path: '/api/x', socket: { remoteAddress: '10.0.0.1' }, get: (name) => headers[name] };
      proxyGuard({ isProduction: true, serveClient: true })(req, {}, (error) => expect(error).toBeUndefined());
      return req.clientIp;
    };
    expect(ipOf({ 'cf-connecting-ip': '203.0.113.7', 'x-sf-client-ip': '1.2.3.4' })).toBe('203.0.113.7');
    expect(ipOf({ 'x-sf-client-ip': '1.2.3.4' })).toBe('10.0.0.1');
    expect(ipOf({ 'cf-connecting-ip': 'not-an-ip' })).toBe('10.0.0.1');
  });
});

test('SERVE_CLIENT=true drops only the PROXY_SECRET rule', () => {
  const production = {
    NODE_ENV: 'production', MONGODB_URI: 'mongodb+srv://u:p@cluster0.example.mongodb.net/skillforge_prod', APP_ORIGIN: ORIGIN,
    EMAIL_PROVIDER: 'brevo', BREVO_API_KEY: 'k', EMAIL_FROM_ADDRESS: 'a@test.dev',
    B2_ENDPOINT: 'https://s3.us-east-005.backblazeb2.com', B2_KEY_ID: 'k', B2_APPLICATION_KEY: 'k', B2_BUCKET: 'b',
  };
  expect(() => loadEnv(production)).toThrow(/PROXY_SECRET/);
  expect(loadEnv({ ...production, SERVE_CLIENT: 'true' }).serveClient).toBe(true);
  expect(() => loadEnv({ ...production, SERVE_CLIENT: 'true', APP_ORIGIN: 'http://x.example' })).toThrow(/APP_ORIGIN/);
  expect(() => loadEnv({ ...production, SERVE_CLIENT: 'yes' })).toThrow(/SERVE_CLIENT/);
});
