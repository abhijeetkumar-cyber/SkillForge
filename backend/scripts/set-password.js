/**
 * Gives an account a new random password and prints it once.
 *
 *   npm run set-password -- --email person@company.com   one account (for example an admin who cannot log in)
 *   npm run set-password -- --demo                       the ten demo accounts of `npm run seed`
 *
 * The normal way is "Forgot password?" on the login page (an email from Brevo). This script is for
 * when that does not work. It needs the database address, so only someone who already has full access
 * to the database can use it.
 *
 * Every session of the account ends, open reset links stop working, and the audit log gets a row.
 * The role and the status do not change.
 * --demo makes two passwords: one for the demo admin and one for the nine others, so a person who
 * gets a trainee login to try the site cannot open the admin account.
 */

const { parseArgs } = require('node:util');
const mongoose = require('mongoose');
const { env } = require('../src/config/env');
const { connectDb, disconnectDb } = require('../src/config/db');
const { User, Session, PasswordReset } = require('../src/models');
const { ROLES } = require('../src/models/enums');
const { hashPassword, generatePassword } = require('../src/utils/password');
const { recordAudit } = require('../src/services/audit.service');
const { USERS } = require('./seed-dev');

/** Sets the password of one account and ends its sessions. Returns the user. Throws when the email is unknown. */
async function setPassword(email, password) {
  const user = await User.findOne({ email: String(email ?? '').trim().toLowerCase() });
  if (!user) throw new Error(`No account uses the email ${email}.`);
  const passwordHash = await hashPassword(password);
  await mongoose.connection.transaction(async () => {
    await User.updateOne({ _id: user._id }, { $set: { passwordHash, passwordChangedAt: new Date() } });
    await Session.deleteMany({ userId: user._id });
    await PasswordReset.deleteMany({ userId: user._id });
  });
  // No actor: a script did it, not a logged-in person.
  await recordAudit({ action: 'auth.password.script', target: { type: 'user', id: user._id } });
  return user;
}

/** New passwords for every demo account that exists. Returns [{ email, role, password }]. */
async function setDemoPasswords() {
  const passwords = { admin: generatePassword(), others: generatePassword() };
  const done = [];
  for (const { email, role } of USERS) {
    if (!(await User.exists({ email }))) continue;
    const password = role === ROLES.ADMIN ? passwords.admin : passwords.others;
    await setPassword(email, password);
    done.push({ email, role, password });
  }
  return done;
}

async function main() {
  const { values } = parseArgs({ options: { email: { type: 'string' }, demo: { type: 'boolean', default: false } } });
  if (Boolean(values.email) === values.demo) throw new Error('Use --email <address> or --demo.');
  try {
    const { host, name } = await connectDb(env.MONGODB_URI);
    console.log(`Connected to ${host} / ${name}`);
    if (values.demo) {
      const rows = await setDemoPasswords();
      console.log(rows.length === 0 ? 'No demo account exists in this database.' : rows.map((row) => `${row.email}  ${row.password}`).join('\n'));
    } else {
      const password = generatePassword();
      const user = await setPassword(values.email, password);
      console.log(`${user.email} (${user.role}, ${user.status})\nNew password: ${password}`);
    }
  } finally {
    await disconnectDb();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('Could not set the password: ' + error.message);
    process.exit(1);
  });
}

module.exports = { setPassword, setDemoPasswords };
