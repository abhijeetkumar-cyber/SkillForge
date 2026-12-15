/**
 * Test helpers: make departments and users directly in the database, and log
 * in as one of them with a Supertest "agent" (an agent keeps cookies between
 * requests, like a browser).
 */

const request = require('supertest');
const { User, Department, Counter, TrainerAssignment } = require('../../src/models');
const { hashPassword } = require('../../src/utils/password');
const { outbox } = require('../../src/services/email/email.service');

const PASSWORD = 'Password123';
let counter = 0;

async function makeDepartment(name = `Department ${++counter}`) {
  return Department.create({ name });
}

/** A user with the given fields. Department, email and employee id are made up when missing. */
async function makeUser({ role = 'admin', password = PASSWORD, departmentId, email, name, ...fields } = {}) {
  const n = ++counter;
  return User.create({
    name: name ?? `Test ${role} ${n}`,
    email: email ?? `${role}${n}@test.dev`,
    passwordHash: await hashPassword(password),
    role,
    departmentId: departmentId ?? (await makeDepartment())._id,
    jobTitle: 'Tester',
    employeeId: await Counter.nextEmployeeId(),
    ...fields,
  });
}

/**
 * Two teams, like the demo data (Phase 3 tests):
 *   admin
 *   manager      → trainer, trainee (trainer: trainer)
 *   otherManager → otherTrainer, otherTrainee (trainer: otherTrainer)
 * The trainees' current trainer rows exist too, as an accepted invite makes them.
 */
async function makeOrg() {
  const department = await makeDepartment('Engineering');
  const departmentId = department._id;
  const admin = await makeUser({ role: 'admin', name: 'Priya Nair', departmentId });
  const manager = await makeUser({ role: 'manager', name: 'Vikram Shah', departmentId });
  const otherManager = await makeUser({ role: 'manager', name: 'Anita Desai', departmentId });
  const trainer = await makeUser({ role: 'trainer', name: 'Asha Verma', departmentId, managerId: manager._id });
  const otherTrainer = await makeUser({ role: 'trainer', name: 'Ravi Kumar', departmentId, managerId: otherManager._id });
  const trainee = await makeUser({ role: 'employee', name: 'Rahul Mehta', departmentId, managerId: manager._id, trainerId: trainer._id });
  const otherTrainee = await makeUser({ role: 'employee', name: 'Sara Khan', departmentId, managerId: otherManager._id, trainerId: otherTrainer._id });
  await TrainerAssignment.create([
    { traineeId: trainee._id, trainerId: trainer._id, assignedById: admin._id },
    { traineeId: otherTrainee._id, trainerId: otherTrainer._id, assignedById: admin._id },
  ]);
  return { department, admin, manager, otherManager, trainer, otherTrainer, trainee, otherTrainee };
}

/** Logs in and returns an agent that sends the session cookie with every request. */
async function loginAs(app, user, password = PASSWORD) {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: user.email, password }).expect(200);
  return agent;
}

/** Waits until check() returns something truthy (for work done in the background, like emails). */
async function waitFor(check, { timeoutMs = 3000 } = {}) {
  const started = Date.now();
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() - started > timeoutMs) throw new Error('waitFor: timed out');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

/** The last email sent to an address (the "log" provider keeps them in `outbox` during tests). */
const lastEmailTo = (email) => outbox.filter((message) => message.to.email === email).at(-1);

/** The token in an email's link, for example /invite/<token> or /reset-password/<token>. */
const tokenInEmail = (message, path) => message.text.match(new RegExp(`/${path}/([A-Za-z0-9_-]{43})`))?.[1];

module.exports = { PASSWORD, makeDepartment, makeUser, makeOrg, loginAs, waitFor, outbox, lastEmailTo, tokenInEmail };
