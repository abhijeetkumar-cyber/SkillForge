/**
 * Jest settings for the backend tests.
 *
 * - testEnvironment 'node': the tests run in Node.js, not in a fake browser.
 * - setupFiles: runs before each test file. It sets the environment variables
 *   for tests (NODE_ENV=test ...), so the tests never read your real .env and
 *   never touch your Atlas database.
 * - testTimeout 60 s: the first run downloads a MongoDB binary (about 100 MB)
 *   for the in-memory database; later runs start in a second or two.
 */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  setupFiles: ['<rootDir>/tests/setupEnv.js'],
  testTimeout: 60_000,
};
