/**
 * Runs before every test file (see jest.config.js → setupFiles).
 *
 * It sets fixed, harmless environment variables for tests. Jest does not read
 * backend/.env, so the tests never see your real keys and never connect to
 * Atlas. Each test file that needs a database starts its own in-memory MongoDB
 * (tests/helpers/testDb.js).
 */

process.env.NODE_ENV = 'test';
process.env.APP_ORIGIN = 'http://localhost:5173';
process.env.LOG_LEVEL = 'silent';
process.env.EMAIL_PROVIDER = 'log';
// Make sure nothing from the shell leaks into the tests.
delete process.env.MONGODB_URI;
delete process.env.PROXY_SECRET;
delete process.env.BREVO_API_KEY;
// Files go to the in-memory store, never to a real B2 bucket.
process.env.STORAGE_PROVIDER = 'memory';
delete process.env.B2_ENDPOINT;
delete process.env.B2_KEY_ID;
delete process.env.B2_APPLICATION_KEY;
delete process.env.B2_BUCKET;
