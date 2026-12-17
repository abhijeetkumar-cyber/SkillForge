/**
 * Reads the environment variables (from backend/.env locally, from the Render
 * dashboard in production) and checks every one of them ONCE, when the server starts.
 *
 * Why check at start-up?
 * A missing or mistyped value (for example a wrong MongoDB address) would
 * otherwise show up much later as a confusing error in the middle of a request.
 * Here the server stops at once and says which variable is wrong.
 *
 * Security rule: error messages name the variable but NEVER print its value,
 * because the value can be a password or an API key.
 */

const { z } = require('zod');

// Turns an empty string into "not set". A line like `BREVO_API_KEY=` in .env
// gives an empty string, and we want that to mean "no value yet".
const optionalText = z.preprocess((value) => (value === '' ? undefined : value), z.string().trim().optional());

// The same idea for whole numbers: "" means "use the default"; "7" becomes 7.
const wholeNumber = (defaultValue, { min, max }) =>
  z.preprocess((value) => (value === '' || value === undefined ? defaultValue : value), z.coerce.number().int().min(min).max(max));

// The four values Backblaze B2 storage needs (section 6 of .env.example).
const B2_KEYS = ['B2_ENDPOINT', 'B2_KEY_ID', 'B2_APPLICATION_KEY', 'B2_BUCKET'];
// true when all four B2 values are set.
const hasB2Values = (values) => B2_KEYS.every((key) => Boolean(values[key]));

// The rules for every variable. Each one matches a section of .env.example.
const schema = z
  .object({
    // 1. Server
    NODE_ENV: z.preprocess((v) => (v === '' ? undefined : v), z.enum(['development', 'test', 'production']).default('development')),
    PORT: wholeNumber(4000, { min: 1, max: 65535 }),
    APP_ORIGIN: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z
        .string({ error: 'is required (the address of the React app, for example http://localhost:5173)' })
        .url('must be a full address such as http://localhost:5173')
        .refine((value) => !value.endsWith('/'), 'must not end with a slash'),
    ),
    // The daily jobs (Phase 8): reminders and clean-up run inside the API every hour. 'false' turns
    // them off (tests, or when a Render Cron Job runs `npm run jobs` instead). Default: on, except in tests.
    JOBS_ENABLED: z.preprocess((v) => (v === '' || v === undefined ? undefined : v), z.enum(['true', 'false'], { error: 'Use true or false.' }).optional()),
    LOG_LEVEL: z.preprocess((v) => (v === '' ? undefined : v), z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info')),
    APP_TIMEZONE: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z
        .string()
        .default('Asia/Kolkata')
        // Intl.DateTimeFormat throws for a time zone name it does not know.
        .refine((zone) => {
          try {
            new Intl.DateTimeFormat('en', { timeZone: zone });
            return true;
          } catch {
            return false;
          }
        }, 'must be a time zone name such as Asia/Kolkata'),
    ),

    // 2. MongoDB. Required, except in tests: tests start their own in-memory database.
    MONGODB_URI: optionalText.refine(
      (value) => value === undefined || /^mongodb(\+srv)?:\/\//.test(value),
      'must start with mongodb+srv:// or mongodb://',
    ),

    // 3. Sessions (used from Phase 2)
    SESSION_DAYS: wholeNumber(7, { min: 1, max: 30 }),
    SESSION_MAX_DAYS: wholeNumber(30, { min: 1, max: 365 }),

    // 4. How the website reaches the API (ADR-013).
    // 'true': this server also sends the website (client/dist), on one address, without a proxy.
    // 'false' (default): the website is on Cloudflare Pages, and its proxy must send PROXY_SECRET in production.
    SERVE_CLIENT: z.preprocess((v) => (v === '' || v === undefined ? 'false' : v), z.enum(['true', 'false'], { error: 'Use true or false.' })),
    PROXY_SECRET: optionalText,

    // 5. Email (used from Phase 2)
    EMAIL_PROVIDER: z.preprocess((v) => (v === '' ? undefined : v), z.enum(['log', 'brevo']).default('log')),
    BREVO_API_KEY: optionalText,
    EMAIL_FROM_NAME: z.preprocess((v) => (v === '' ? undefined : v), z.string().trim().default('SkillForge Training')),
    EMAIL_FROM_ADDRESS: optionalText.refine((value) => value === undefined || z.email().safeParse(value).success, 'must be an email address'),

    // 6. File storage (used from Phase 5): b2 = Backblaze B2 (free up to 10 GB, no card); memory = files kept
    //    in the server's memory (development and tests only; they disappear when the server stops).
    //    Empty: b2 when the four B2 values are set, else memory (never in production: the rule below refuses it).
    STORAGE_PROVIDER: z.preprocess((v) => (v === '' ? undefined : v), z.enum(['b2', 'memory']).optional()),
    // The S3 endpoint of the bucket, for example https://s3.us-east-005.backblazeb2.com (the region is read from it).
    B2_ENDPOINT: optionalText.refine((value) => value === undefined || /^https:\/\/s3\.[a-z0-9-]+\.backblazeb2\.com\/?$/.test(value), 'must look like https://s3.<region>.backblazeb2.com'),
    B2_KEY_ID: optionalText,
    B2_APPLICATION_KEY: optionalText,
    B2_BUCKET: optionalText,
    STORAGE_UPLOAD_URL_SECONDS: wholeNumber(600, { min: 60, max: 3600 }),
    STORAGE_DOWNLOAD_URL_SECONDS: wholeNumber(300, { min: 30, max: 3600 }),
  })
  // Rules that depend on more than one variable.
  .superRefine((values, ctx) => {
    // The server needs a database everywhere except in the test runner.
    if (values.NODE_ENV !== 'test' && !values.MONGODB_URI) {
      ctx.addIssue({ code: 'custom', path: ['MONGODB_URI'], message: 'is required (see section 2 of .env.example)' });
    }
    // In production every request must come through the Cloudflare proxy (ADR-011), unless this server sends the website itself (ADR-013).
    if (values.NODE_ENV === 'production' && values.SERVE_CLIENT !== 'true' && (!values.PROXY_SECRET || values.PROXY_SECRET.length < 32)) {
      ctx.addIssue({ code: 'custom', path: ['PROXY_SECRET'], message: 'is required in production and must be at least 32 characters (or set SERVE_CLIENT=true when this server also sends the website)' });
    }
    // A production site must be served over https, or the Secure cookie is never sent.
    if (values.NODE_ENV === 'production' && values.APP_ORIGIN && !values.APP_ORIGIN.startsWith('https://')) {
      ctx.addIssue({ code: 'custom', path: ['APP_ORIGIN'], message: 'must start with https:// in production' });
    }
    if (values.NODE_ENV === 'production' && values.MONGODB_URI) {
      // Without a name after the host, MongoDB silently uses a database called "test".
      if (!/^mongodb(\+srv)?:\/\/[^/]+\/[^/?]+/.test(values.MONGODB_URI)) {
        ctx.addIssue({ code: 'custom', path: ['MONGODB_URI'], message: 'must name the database after the host in production, for example ...mongodb.net/skillforge_prod' });
      }
      // mongodb+srv:// always encrypts the connection; plain mongodb:// does so only with tls=true.
      const plain = values.MONGODB_URI.startsWith('mongodb://');
      const onThisComputer = /^mongodb:\/\/([^@/]*@)?(localhost|127\.0\.0\.1)(:\d+)?\//.test(values.MONGODB_URI);
      if (plain && !onThisComputer && !/[?&](tls|ssl)=true(&|$)/.test(values.MONGODB_URI)) {
        ctx.addIssue({ code: 'custom', path: ['MONGODB_URI'], message: 'must use an encrypted connection in production (mongodb+srv://, or tls=true)' });
      }
    }
    // Accounts start with an emailed link, so a production site without email cannot add anyone.
    if (values.NODE_ENV === 'production' && values.EMAIL_PROVIDER !== 'brevo') {
      ctx.addIssue({ code: 'custom', path: ['EMAIL_PROVIDER'], message: 'must be brevo in production (invitations and password resets are sent by email)' });
    }
    // Sending through Brevo needs the key and a verified sender.
    if (values.EMAIL_PROVIDER === 'brevo') {
      if (!values.BREVO_API_KEY) ctx.addIssue({ code: 'custom', path: ['BREVO_API_KEY'], message: 'is required when EMAIL_PROVIDER=brevo' });
      if (!values.EMAIL_FROM_ADDRESS) ctx.addIssue({ code: 'custom', path: ['EMAIL_FROM_ADDRESS'], message: 'is required when EMAIL_PROVIDER=brevo' });
    }
    // File storage: B2 needs its four values; production must use B2.
    const storage = values.STORAGE_PROVIDER ?? (hasB2Values(values) ? 'b2' : 'memory');
    if (storage === 'b2') {
      for (const key of B2_KEYS) {
        if (!values[key]) ctx.addIssue({ code: 'custom', path: [key], message: 'is required when STORAGE_PROVIDER=b2 (see section 6 of .env.example)' });
      }
    }
    if (values.NODE_ENV === 'production' && storage !== 'b2') {
      ctx.addIssue({ code: 'custom', path: ['STORAGE_PROVIDER'], message: 'must be b2 in production (files in memory would be lost)' });
    }
    // The longest session cannot be shorter than a normal session.
    if (values.SESSION_MAX_DAYS < values.SESSION_DAYS) {
      ctx.addIssue({ code: 'custom', path: ['SESSION_MAX_DAYS'], message: 'must be at least SESSION_DAYS' });
    }
  });

/**
 * Checks a set of variables and returns a frozen config object.
 * `source` is process.env normally; tests pass their own object.
 * Throws an Error that lists the wrong variables by NAME only.
 */
function loadEnv(source = process.env) {
  const result = schema.safeParse(source);

  if (!result.success) {
    // One line per problem, for example "  - MONGODB_URI: is required ...". No values.
    const lines = result.error.issues.map((issue) => `  - ${issue.path.join('.') || '(env)'}: ${issue.message}`);
    const error = new Error(`Invalid environment variables:\n${lines.join('\n')}\nFix backend/.env (see backend/.env.example) and start again.`);
    error.name = 'EnvError';
    throw error;
  }

  // Object.freeze: no code can change the config while the server runs.
  return Object.freeze({
    ...result.data,
    isProduction: result.data.NODE_ENV === 'production',
    isTest: result.data.NODE_ENV === 'test',
    serveClient: result.data.SERVE_CLIENT === 'true',
    jobsEnabled: result.data.JOBS_ENABLED ? result.data.JOBS_ENABLED === 'true' : result.data.NODE_ENV !== 'test',
    // The file storage in use (see STORAGE_PROVIDER above).
    storageProvider: result.data.STORAGE_PROVIDER ?? (hasB2Values(result.data) ? 'b2' : 'memory'),
  });
}

// The config of this process, checked once when this file is first required.
const env = loadEnv();

module.exports = { env, loadEnv };
