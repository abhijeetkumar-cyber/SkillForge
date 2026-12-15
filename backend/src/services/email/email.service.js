/**
 * Sends emails (ADR-010, plan Section 6.1).
 *
 *   await sendEmail({ to: { email, name }, template: 'invitation', data: { ... } })
 *
 * Providers (EMAIL_PROVIDER in .env):
 *   log    development and tests: nothing is sent. In development the email
 *          (with its link) is printed to the terminal, so you can click it.
 *          In tests it goes into `outbox`, so tests can read the link.
 *   brevo  production: Brevo's REST API (POST /v3/smtp/email) with Node's
 *          built-in fetch. The API key goes in a header and is never logged.
 *
 * sendEmail() THROWS when the email could not be sent. Callers decide what a
 * failure means (ADR-011: save emailStatus 'failed', never undo the database
 * change, never half-create an account).
 */

const { env } = require('../../config/env');
const { logger } = require('../../utils/logger');
const templates = require('./templates');

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
const SEND_TIMEOUT_MS = 10_000;

/** Emails "sent" with the log provider while NODE_ENV=test. Tests read and clear it. */
const outbox = [];

class EmailError extends Error {
  constructor(message, { status = null } = {}) {
    super(message);
    this.name = 'EmailError';
    this.status = status;
  }
}

// Tests can swap the transport to simulate a Brevo failure. null = use EMAIL_PROVIDER.
let transportOverride = null;

/** For tests only: replace how emails are delivered (pass null to restore). */
function setEmailTransportForTests(transport) {
  if (!env.isTest) throw new Error('setEmailTransportForTests() is only for tests.');
  transportOverride = transport;
}

/** The "log" provider: prints the email in development; keeps it in `outbox` in tests. */
async function logTransport(message) {
  if (env.isTest) {
    outbox.push(message);
    return { messageId: `test-${outbox.length}` };
  }
  if (env.isProduction) {
    // Never print links (they contain tokens) into production logs.
    logger.warn({ to: message.to.email, template: message.template }, 'EMAIL_PROVIDER=log in production: the email was NOT sent');
    return { messageId: null };
  }
  // Development: print the plain-text version so the link can be clicked in the terminal.
  console.log(`\n──── Email (not sent: EMAIL_PROVIDER=log) ────\nTo: ${message.to.name} <${message.to.email}>\nSubject: ${message.subject}\n\n${message.text}\n──────────────────────────────────────────────\n`);
  return { messageId: null };
}

/** The "brevo" provider. */
async function brevoTransport(message) {
  let response;
  try {
    response = await fetch(BREVO_URL, {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: env.EMAIL_FROM_NAME, email: env.EMAIL_FROM_ADDRESS },
        to: [{ email: message.to.email, name: message.to.name }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
        tags: [message.template],
      }),
      // Give up after 10 seconds instead of waiting forever.
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
  } catch (error) {
    throw new EmailError(`Brevo could not be reached (${error.name}).`);
  }
  if (!response.ok) {
    // Brevo's error body is { code, message }. It never contains our key.
    const body = await response.json().catch(() => ({}));
    throw new EmailError(`Brevo refused the email: ${response.status} ${body.code ?? ''} ${body.message ?? ''}`.trim(), { status: response.status });
  }
  const body = await response.json().catch(() => ({}));
  return { messageId: body.messageId ?? null };
}

/**
 * Builds the email from its template and sends it.
 * to: { email, name }; template: a key of ./templates; data: the template's values.
 * Returns { messageId }. Throws EmailError (or the template's error) on failure.
 */
async function sendEmail({ to, template, data }) {
  const build = templates[template];
  if (!build) throw new Error(`Unknown email template: ${template}`);
  const { subject, html, text } = build({ ...data, appOrigin: env.APP_ORIGIN });
  const message = { to, template, subject, html, text };

  const transport = transportOverride ?? (env.EMAIL_PROVIDER === 'brevo' ? brevoTransport : logTransport);
  const result = await transport(message);
  logger.info({ template, to: to.email }, 'Email sent');
  return result;
}

module.exports = { sendEmail, outbox, EmailError, setEmailTransportForTests };
