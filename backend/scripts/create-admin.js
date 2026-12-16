/**
 * Creates an admin account: the ONLY way to make the first user.
 *
 * SkillForge is invite-only (ADR-011), and only staff can invite, so somebody
 * must exist before the first invitation. This script makes that admin
 * directly in the database. It works on your laptop and against Atlas.
 *
 *   npm run create-admin
 *   npm run create-admin -- --name "Priya Nair" --email priya@company.com \
 *                           --department "People and Culture" --job-title "L&D Lead"
 *
 * Missing values are asked for. The password is ALWAYS asked for (it is never
 * a command-line argument, because the shell history would keep it) and is not
 * shown while you type.
 *
 * The function createAdmin() is exported too, so tests can call it.
 */

const readline = require('node:readline');
const { parseArgs } = require('node:util');
const { env } = require('../src/config/env');
const { connectDb, disconnectDb } = require('../src/config/db');
const { User, Department, Counter, syncAllIndexes } = require('../src/models');
const { ROLES } = require('../src/models/enums');
const { hashPassword, weakPasswordProblem } = require('../src/utils/password');

/**
 * Creates the admin and, if needed, their department. Returns the new user.
 * Throws an Error with a clear message when the input is wrong.
 */
async function createAdmin({ name, email, password, departmentName, jobTitle }) {
  const cleanEmail = String(email ?? '').trim().toLowerCase();
  if (await User.exists({ email: cleanEmail })) {
    throw new Error('An account with this email already exists.');
  }

  // The first admin can do everything, so a guessable password is refused here too.
  const weak = weakPasswordProblem(password, { email: cleanEmail });
  if (weak) throw new Error(weak);

  // Hash first: a password that breaks the rule stops here, before anything is saved.
  const passwordHash = await hashPassword(password);

  // Find the department without regard to capitals, or create it.
  const department =
    (await Department.findOne({ name: String(departmentName ?? '').trim() }).collation({ locale: 'en', strength: 2 })) ??
    (await Department.create({ name: departmentName }));

  const user = new User({
    name,
    email: cleanEmail,
    passwordHash,
    role: ROLES.ADMIN,
    departmentId: department._id,
    jobTitle,
    employeeId: 'SF-0000', // a valid placeholder; the real id comes next
  });
  // Check every field BEFORE taking an employee id, so a typo does not use up a number.
  await user.validate();
  user.employeeId = await Counter.nextEmployeeId();
  await user.save();
  return user;
}

// ---------- The command-line part (runs only with `node scripts/create-admin.js`) ----------

/**
 * Reads answers one line at a time from the keyboard (or from a pipe).
 * The line ITERATOR keeps every line that arrives, even lines typed or piped
 * before the question is printed, so no answer is lost.
 */
function createPrompter() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  const lines = rl[Symbol.asyncIterator]();

  /** Asks one question. With hidden: true, the typed characters are not shown on screen. */
  async function ask(question, { hidden = false } = {}) {
    process.stdout.write(question);
    // readline shows each typed character through _writeToOutput; hide them for passwords.
    if (hidden) rl._writeToOutput = () => {};
    const { value, done } = await lines.next();
    if (hidden) {
      rl._writeToOutput = (text) => rl.output.write(text);
      process.stdout.write('\n');
    }
    // The input ended (Ctrl+D, or a pipe with too few lines): stop with a clear error.
    if (done) throw new Error('The input ended before every question was answered.');
    return value.trim();
  }

  return { ask, close: () => rl.close() };
}

async function main() {
  const { values } = parseArgs({
    options: {
      name: { type: 'string' },
      email: { type: 'string' },
      department: { type: 'string' },
      'job-title': { type: 'string' },
    },
  });

  const { ask, close } = createPrompter();
  try {
    const name = values.name ?? (await ask('Full name: '));
    const email = values.email ?? (await ask('Work email: '));
    const departmentName = values.department ?? (await ask('Department (created if new): '));
    const jobTitle = values['job-title'] ?? (await ask('Job title: '));
    const password = await ask('Password (8+ characters, a letter and a number): ', { hidden: true });
    const again = await ask('Type the password again: ', { hidden: true });
    if (password !== again) throw new Error('The two passwords are not the same.');

    const { host, name: database } = await connectDb(env.MONGODB_URI);
    console.log(`Connected to ${host} / ${database}`);
    await syncAllIndexes();

    const user = await createAdmin({ name, email, password, departmentName, jobTitle });
    console.log(`Admin created: ${user.name} <${user.email}>, employee id ${user.employeeId}`);
  } finally {
    close();
    await disconnectDb();
  }
}

// require.main === module is true only when this file is run directly, not when it is imported.
if (require.main === module) {
  main().catch((error) => {
    // A Mongoose validation error lists each wrong field; other errors have one message.
    const details = error.errors ? Object.values(error.errors).map((e) => `  - ${e.path}: ${e.message}`) : [];
    console.error(['Could not create the admin: ' + error.message, ...details].join('\n'));
    process.exit(1);
  });
}

module.exports = { createAdmin };
