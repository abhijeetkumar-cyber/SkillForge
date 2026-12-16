/**
 * A check of the database before a production server starts.
 *
 * The demo accounts of `npm run seed` (admin@skillforge.dev and nine others) have a password that is
 * written in the code. On a public site anyone could log in as an admin. The seed refuses to run in
 * production, but it cannot know that a development database is later used for the live site.
 * So the production server looks for these accounts and does not start while one is active.
 */

const { User } = require('../models');
const { USER_STATUS } = require('../models/enums');

// Every account of the seed uses this domain (scripts/seed-dev.js).
const DEMO_EMAIL = /@skillforge\.dev$/;

/** Throws when an active demo account exists. Does nothing outside production. */
async function refuseDemoAccounts({ isProduction }) {
  if (!isProduction) return;
  const count = await User.countDocuments({ email: DEMO_EMAIL, status: USER_STATUS.ACTIVE });
  if (count === 0) return;
  throw new Error(
    `This database has ${count} active demo account(s) (@skillforge.dev) with a public password. ` +
      'Use a separate production database in MONGODB_URI, or deactivate these accounts first (Workspace → Users).',
  );
}

module.exports = { refuseDemoAccounts };
