/**
 * The start-up checks of the environment variables (config/env.js), the
 * session cookie settings (config/cookies.js) and hiding database passwords.
 */

const { loadEnv } = require('../src/config/env');
const { sessionCookieName, sessionCookieOptions, clearSessionCookieOptions } = require('../src/config/cookies');
const { hideCredentials } = require('../src/config/db');

// A complete, valid development setup. Each test changes one thing.
// Production sends real email.
const BREVO_VALUES = { EMAIL_PROVIDER: 'brevo', BREVO_API_KEY: 'xkeysib-test', EMAIL_FROM_ADDRESS: 'training@company.com' };

const VALID = {
  NODE_ENV: 'development',
  APP_ORIGIN: 'http://localhost:5173',
  MONGODB_URI: 'mongodb+srv://ana:hunter2-secret@cluster0.abcde.mongodb.net/skillforge',
};

// Made-up B2 values (never real ones in tests).
const B2_VALUES = { B2_ENDPOINT: 'https://s3.us-east-005.backblazeb2.com', B2_KEY_ID: 'test-key-id', B2_APPLICATION_KEY: 'test-application-key', B2_BUCKET: 'skillforge-files-test' };

describe('loadEnv', () => {
  test('fills in the defaults of the variables that are not set', () => {
    const config = loadEnv(VALID);

    expect(config).toMatchObject({
      PORT: 4000,
      LOG_LEVEL: 'info',
      APP_TIMEZONE: 'Asia/Kolkata',
      SESSION_DAYS: 7,
      SESSION_MAX_DAYS: 30,
      EMAIL_PROVIDER: 'log',
      STORAGE_UPLOAD_URL_SECONDS: 600,
      STORAGE_DOWNLOAD_URL_SECONDS: 300,
      isProduction: false,
    });
  });

  test('treats an empty value (KEY=) as "not set"', () => {
    const config = loadEnv({ ...VALID, PORT: '', BREVO_API_KEY: '' });

    expect(config.PORT).toBe(4000);
    expect(config.BREVO_API_KEY).toBeUndefined();
  });

  test('stops when MONGODB_URI is missing outside tests', () => {
    expect(() => loadEnv({ ...VALID, MONGODB_URI: '' })).toThrow(/MONGODB_URI: is required/);
  });

  test('names the wrong variables but never prints their values', () => {
    let message = '';
    try {
      loadEnv({ ...VALID, PORT: 'not-a-number', APP_ORIGIN: 'http://localhost:5173/' });
    } catch (error) {
      message = error.message;
    }

    expect(message).toMatch(/PORT/);
    expect(message).toMatch(/APP_ORIGIN: must not end with a slash/);
    // The password in MONGODB_URI never appears in the error.
    expect(message).not.toContain('hunter2');
  });

  test('requires a long PROXY_SECRET and an https APP_ORIGIN in production', () => {
    expect(() => loadEnv({ ...VALID, NODE_ENV: 'production' })).toThrow(/PROXY_SECRET/);
    expect(() => loadEnv({ ...VALID, NODE_ENV: 'production', PROXY_SECRET: 'x'.repeat(64) })).toThrow(/APP_ORIGIN: must start with https/);

    const production = { ...VALID, NODE_ENV: 'production', PROXY_SECRET: 'x'.repeat(64), APP_ORIGIN: 'https://skillforge.pages.dev', ...BREVO_VALUES, ...B2_VALUES };
    const config = loadEnv(production);
    expect(config.isProduction).toBe(true);
    expect(config.storageProvider).toBe('b2');
  });

  test('production needs Brevo, a named database and an encrypted database connection', () => {
    const production = { ...VALID, NODE_ENV: 'production', PROXY_SECRET: 'x'.repeat(64), APP_ORIGIN: 'https://skillforge.pages.dev', ...BREVO_VALUES, ...B2_VALUES };
    expect(() => loadEnv({ ...production, EMAIL_PROVIDER: 'log' })).toThrow(/EMAIL_PROVIDER: must be brevo in production/);
    for (const uri of ['mongodb+srv://u:p@c.mongodb.net', 'mongodb+srv://u:p@c.mongodb.net/', 'mongodb+srv://u:p@c.mongodb.net/?retryWrites=true']) {
      expect(() => loadEnv({ ...production, MONGODB_URI: uri })).toThrow(/MONGODB_URI: must name the database/);
    }
    expect(() => loadEnv({ ...production, MONGODB_URI: 'mongodb://u:p@db.example.com:27017/live' })).toThrow(/MONGODB_URI: must use an encrypted connection/);
    expect(loadEnv({ ...production, MONGODB_URI: 'mongodb://u:p@db.example.com:27017/live?tls=true' }).isProduction).toBe(true);
    // Development is not affected.
    expect(loadEnv({ ...VALID, MONGODB_URI: 'mongodb://localhost:27017' }).isProduction).toBe(false);
  });

  test('file storage: memory without B2 values in development; B2 needs its four values; production must use B2', () => {
    expect(loadEnv(VALID).storageProvider).toBe('memory');
    expect(loadEnv({ ...VALID, ...B2_VALUES }).storageProvider).toBe('b2');
    expect(() => loadEnv({ ...VALID, STORAGE_PROVIDER: 'b2' })).toThrow(/B2_ENDPOINT[\s\S]*B2_KEY_ID[\s\S]*B2_APPLICATION_KEY[\s\S]*B2_BUCKET/);
    // An endpoint that is not a B2 S3 endpoint is refused.
    expect(() => loadEnv({ ...VALID, ...B2_VALUES, B2_ENDPOINT: 'https://example.com' })).toThrow(/B2_ENDPOINT/);
    const production = { ...VALID, NODE_ENV: 'production', PROXY_SECRET: 'x'.repeat(64), APP_ORIGIN: 'https://skillforge.pages.dev', ...BREVO_VALUES };
    expect(() => loadEnv(production)).toThrow(/STORAGE_PROVIDER: must be b2 in production/);
    expect(() => loadEnv({ ...production, ...B2_VALUES, STORAGE_PROVIDER: 'memory' })).toThrow(/STORAGE_PROVIDER/);
    // The secret key never appears in an error.
    try {
      loadEnv({ ...VALID, B2_APPLICATION_KEY: 'super-secret-b2-key', STORAGE_PROVIDER: 'b2' });
    } catch (error) {
      expect(error.message).not.toContain('super-secret-b2-key');
    }
  });

  test('requires the Brevo key and sender when EMAIL_PROVIDER=brevo', () => {
    expect(() => loadEnv({ ...VALID, EMAIL_PROVIDER: 'brevo' })).toThrow(/BREVO_API_KEY[\s\S]*EMAIL_FROM_ADDRESS/);
  });

  test('refuses an unknown time zone', () => {
    expect(() => loadEnv({ ...VALID, APP_TIMEZONE: 'Mars/Olympus' })).toThrow(/APP_TIMEZONE/);
  });
});

describe('session cookie settings', () => {
  test('development: plain name, not Secure (http://localhost)', () => {
    const dev = { isProduction: false };

    expect(sessionCookieName(dev)).toBe('sf_session');
    expect(sessionCookieOptions(dev, 1000)).toEqual({ httpOnly: true, secure: false, sameSite: 'lax', path: '/', maxAge: 1000 });
  });

  test('production: __Host- name, Secure, host-only (no domain)', () => {
    const prod = { isProduction: true };
    const options = sessionCookieOptions(prod, 1000);

    expect(sessionCookieName(prod)).toBe('__Host-sf_session');
    expect(options).toMatchObject({ httpOnly: true, secure: true, sameSite: 'lax', path: '/' });
    expect(options.domain).toBeUndefined();
  });

  test('the logout options match the login options, without maxAge', () => {
    expect(clearSessionCookieOptions({ isProduction: true })).toEqual({ httpOnly: true, secure: true, sameSite: 'lax', path: '/' });
  });
});

describe('hideCredentials', () => {
  test('removes the user name and password from a MongoDB address', () => {
    expect(hideCredentials('failed: mongodb+srv://ana:hunter2@cluster0.mongodb.net/x')).toBe('failed: mongodb+srv://***@cluster0.mongodb.net/x');
  });
});
