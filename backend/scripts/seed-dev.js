/**
 * Fills the database with the frontend's demo people, for development only.
 *
 *   npm run seed            → only into an EMPTY database (no users yet)
 *   npm run seed -- --reset → deletes the people data first, then seeds
 *   npm run seed -- --add   → adds the demo people NEXT TO the people already there
 *                             (4.67): nothing is deleted; the demo people get the next
 *                             free employee ids; a department with the same name is reused
 *
 * What it creates (the people of the demo accounts that the login page shows
 * in development, components/auth/DemoAccounts.jsx):
 *   - 5 departments, the company settings
 *   - 10 users (password "Password123"), employee ids SF-1001 … SF-1010,
 *     the employee id counter at 1010 (the next person gets SF-1011).
 *     With --add: the next free ids from the counter instead (for example SF-1002 … SF-1011)
 *   - the current trainer of each trainee (TrainerAssignment rows)
 * No courses, library links or enrollments: staff make courses in the course builder
 * (seeding demo content waits for the learner's approval, inputs-needed A3 and A4).
 *
 * It REFUSES to run when NODE_ENV is production: demo accounts with a public
 * password must never exist in the real database.
 */

const { parseArgs } = require('node:util');
const mongoose = require('mongoose');
const { env } = require('../src/config/env');
const { connectDb, disconnectDb } = require('../src/config/db');
const { User, Session, Invitation, PasswordReset, Department, Settings, Counter, TrainerAssignment, Enrollment, LearningPath, ActivityProgress, QuizAttempt, AttemptGrant, Submission, Certificate, Notification, syncAllIndexes } = require('../src/models');
const { ROLES } = require('../src/models/enums');
const { hashPassword } = require('../src/utils/password');

const DEMO_PASSWORD = 'Password123';

const DEPARTMENTS = [
  { key: 'engineering', name: 'Engineering', description: 'Product engineering and platform teams.' },
  { key: 'people', name: 'People and Culture', description: 'HR, learning and development.' },
  { key: 'sales', name: 'Sales', description: 'Sales and customer success.' },
  { key: 'finance', name: 'Finance', description: 'Finance, accounts and reporting.' },
  { key: 'operations', name: 'Operations', description: 'Facilities and business operations.' },
];

// key: a short name used only inside this script to link managers and trainers.
// The order matters: a manager or trainer comes before the people who point to them.
const USERS = [
  { key: 'admin', name: 'Priya Nair', email: 'admin@skillforge.dev', role: ROLES.ADMIN, department: 'people', jobTitle: 'Learning and Development Lead', employeeId: 'SF-1001' },
  { key: 'manager1', name: 'Vikram Shah', email: 'manager@skillforge.dev', role: ROLES.MANAGER, department: 'engineering', jobTitle: 'Engineering Manager', employeeId: 'SF-1002' },
  { key: 'manager2', name: 'Anita Desai', email: 'anita.desai@skillforge.dev', role: ROLES.MANAGER, department: 'sales', jobTitle: 'Business Operations Manager', employeeId: 'SF-1003' },
  { key: 'trainer1', name: 'Asha Verma', email: 'trainer@skillforge.dev', role: ROLES.TRAINER, department: 'engineering', jobTitle: 'Senior Full Stack Engineer', employeeId: 'SF-1004', manager: 'manager1' },
  { key: 'trainer2', name: 'Rohan Gupta', email: 'rohan.gupta@skillforge.dev', role: ROLES.TRAINER, department: 'sales', jobTitle: 'Sales and Finance Trainer', employeeId: 'SF-1005', manager: 'manager2' },
  { key: 'employee1', name: 'Rahul Mehta', email: 'employee@skillforge.dev', role: ROLES.EMPLOYEE, department: 'engineering', jobTitle: 'Software Engineer', employeeId: 'SF-1006', manager: 'manager1', trainer: 'trainer1' },
  { key: 'employee2', name: 'Meera Iyer', email: 'meera.iyer@skillforge.dev', role: ROLES.EMPLOYEE, department: 'engineering', jobTitle: 'Frontend Developer', employeeId: 'SF-1007', manager: 'manager1', trainer: 'trainer1' },
  { key: 'employee3', name: 'Karan Malhotra', email: 'karan.malhotra@skillforge.dev', role: ROLES.EMPLOYEE, department: 'engineering', jobTitle: 'QA Engineer', employeeId: 'SF-1008', manager: 'manager1' },
  { key: 'employee4', name: 'Sneha Pillai', email: 'sneha.pillai@skillforge.dev', role: ROLES.EMPLOYEE, department: 'sales', jobTitle: 'Account Executive', employeeId: 'SF-1009', manager: 'manager2', trainer: 'trainer2' },
  { key: 'employee5', name: 'Deepak Joshi', email: 'deepak.joshi@skillforge.dev', role: ROLES.EMPLOYEE, department: 'finance', jobTitle: 'Financial Analyst', employeeId: 'SF-1010', manager: 'manager2', trainer: 'trainer2' },
];

// The collections this script owns. --reset empties exactly these.
// Course assignments and learning paths (Phase 6), and progress, quiz tries, extra attempts, hand-ins and
// certificates (Phase 7) belong to people too: a reset would leave them pointing nowhere.
const PEOPLE_MODELS = [
  User,
  Session,
  Invitation,
  PasswordReset,
  Department,
  Settings,
  Counter,
  TrainerAssignment,
  Enrollment,
  LearningPath,
  ActivityProgress,
  QuizAttempt,
  AttemptGrant,
  Submission,
  Certificate,
  Notification,
];

/**
 * Seeds the demo data. Returns { departments, users } counts
 * (departments: the departments it made; with add, a reused one is not counted).
 * config: the checked environment (only isProduction is used).
 * reset: delete the people data first. add: keep the people already there (4.67).
 */
async function seedDev({ reset = false, add = false, config }) {
  if (config.isProduction) {
    throw new Error('The demo seed never runs in production (NODE_ENV=production).');
  }
  if (reset && add) {
    throw new Error('Choose --reset or --add, not both.');
  }
  if (reset) {
    await Promise.all(PEOPLE_MODELS.map((model) => model.deleteMany({})));
  } else if (add) {
    // Adding twice would make the same demo email twice: stop before any change.
    // mongoose.trusted: the app's sanitizeFilter drops query operators such as $in unless trusted.
    if (await User.exists({ email: mongoose.trusted({ $in: USERS.map((person) => person.email) }) })) {
      throw new Error('The demo accounts are already in this database.');
    }
  } else if (await User.exists({})) {
    throw new Error('The database already has users. Run "npm run seed -- --add" to add the demo people next to them, or "npm run seed -- --reset" to delete them and seed again.');
  }

  // A department name is unique without regard to case (Department.js), so --add reuses
  // a department of the same name instead of failing on the unique index.
  const departmentId = {};
  let madeDepartments = 0;
  for (const { key, name, description } of DEPARTMENTS) {
    const existing = add ? await Department.findOne({ name }).collation({ locale: 'en', strength: 2 }) : null;
    if (existing) {
      departmentId[key] = existing._id;
    } else {
      departmentId[key] = (await Department.create({ name, description }))._id;
      madeDepartments += 1;
    }
  }

  await Settings.getSettings(); // the defaults: invite links 7 days, falling behind after 14 days

  // One hash for all ten demo users: the password is the same, and bcrypt is slow on purpose.
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const userId = {};
  for (const person of USERS) {
    const user = await User.create({
      name: person.name,
      email: person.email,
      passwordHash,
      role: person.role,
      departmentId: departmentId[person.department],
      jobTitle: person.jobTitle,
      // --add: the next free id, so the ids of the people already there stay theirs.
      employeeId: add ? await Counter.nextEmployeeId() : person.employeeId,
      managerId: person.manager ? userId[person.manager] : null,
      trainerId: person.trainer ? userId[person.trainer] : null,
    });
    userId[person.key] = user._id;
  }

  // The next new person gets SF-1011, after the last demo id. With --add, nextEmployeeId()
  // already moved the counter past the ids it gave.
  if (!add) await Counter.updateOne({ _id: 'employeeId' }, { $set: { seq: 1010 } }, { upsert: true });

  // The history row of each current trainer, assigned by the trainee's manager.
  await TrainerAssignment.insertMany(
    USERS.filter((person) => person.trainer).map((person) => ({
      traineeId: userId[person.key],
      trainerId: userId[person.trainer],
      assignedById: userId[person.manager],
    })),
  );

  return { departments: madeDepartments, users: USERS.length };
}

async function main() {
  const { values } = parseArgs({ options: { reset: { type: 'boolean', default: false }, add: { type: 'boolean', default: false } } });

  try {
    // Check before connecting, so production is never even touched.
    if (env.isProduction) throw new Error('The demo seed never runs in production (NODE_ENV=production).');
    const { host, name } = await connectDb(env.MONGODB_URI);
    console.log(`Connected to ${host} / ${name}`);
    await syncAllIndexes();
    const counts = await seedDev({ reset: values.reset, add: values.add, config: env });
    console.log(`Seeded ${counts.departments} departments and ${counts.users} users. Password for every demo user: ${DEMO_PASSWORD}`);
  } finally {
    await disconnectDb();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('Seed failed: ' + error.message);
    process.exit(1);
  });
}

module.exports = { seedDev, DEMO_PASSWORD, USERS, DEPARTMENTS };
