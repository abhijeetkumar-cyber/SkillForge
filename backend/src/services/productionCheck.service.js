/**
 * A check of the database before a production server starts.
 *
 * The demo accounts of `npm run seed` (admin@skillforge.dev and nine others) once shared a password that
 * was written in the code and the docs ("Password123"). On a public site anyone could log in as an admin
 * with it. The seed refuses to run in production, but it cannot know that a development database is later
 * used for the live site. So the production server looks for active demo accounts that STILL use a public
 * password, and does not start while one exists.
 *
 * Since 2026-12-16 the seed and `npm run set-password -- --demo` give demo accounts random passwords that
 * are not in the code, so a demo account with such a password may be live (4.85).
 */

const { User } = require('../models');
const { USER_STATUS } = require('../models/enums');
const { verifyPassword } = require('../utils/password');

// Every account of the seed uses this domain (scripts/seed-dev.js).
const DEMO_EMAIL = /@skillforge\.dev$/;
// The passwords that were public (the old seed, the old docs). A demo account with one of them must never be live.
const PUBLIC_PASSWORDS = ['Password123'];

/** Throws when an active demo account uses a public password. Does nothing outside production. */
async function refuseDemoAccounts({ isProduction }) {
  if (!isProduction) return;
  const demos = await User.find({ email: DEMO_EMAIL, status: USER_STATUS.ACTIVE }).select('+passwordHash email');
  let count = 0;
  for (const demo of demos) {
    // bcrypt is slow on purpose; there are at most a few demo accounts, and this runs once at start-up.
    for (const password of PUBLIC_PASSWORDS) {
      if (demo.passwordHash && (await verifyPassword(password, demo.passwordHash))) {
        count += 1;
        break;
      }
    }
  }
  if (count === 0) return;
  throw new Error(
    `This database has ${count} active demo account(s) (@skillforge.dev) with a public password. ` +
      'Give them new passwords (npm run set-password -- --demo), or deactivate them first (Workspace → Users).',
  );
}

module.exports = { refuseDemoAccounts, PUBLIC_PASSWORDS };
