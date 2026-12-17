/**
 * POST /api/admin/users: an admin makes an account without an invite. The person logs in at once
 * with the email and the password the admin typed.
 */

const request = require('supertest');
const { createApp } = require('../src/app');
const { User, Invitation, TrainerAssignment, AuditLog } = require('../src/models');
const { setEmailTransportForTests } = require('../src/services/email/email.service');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, loginAs, waitFor, outbox, lastEmailTo } = require('./helpers/factories');

let app;
let org;

beforeAll(startTestDb);
beforeEach(async () => {
  await clearTestDb();
  outbox.length = 0;
  setEmailTransportForTests(null);
  app = createApp();
  org = await makeOrg();
});
afterAll(stopTestDb);

const id = (doc) => String(doc._id);
const NEW_PASSWORD = 'Granite-Lake-42';

/** The form's values for a new trainee of org.manager, with changes. */
const accountValues = (changes = {}) => ({
  name: 'Neha Joshi',
  email: 'neha.joshi@company.test',
  role: 'employee',
  departmentId: id(org.department),
  jobTitle: 'Analyst',
  managerId: id(org.manager),
  trainerId: id(org.trainer),
  password: NEW_PASSWORD,
  ...changes,
});

describe('POST /admin/users (account without an invite)', () => {
  test('admin makes a trainee; the person logs in with that email and password at once', async () => {
    const admin = await loginAs(app, org.admin);
    const { body } = await admin.post('/api/admin/users').send(accountValues()).expect(201);

    expect(body).toMatchObject({
      name: 'Neha Joshi',
      email: 'neha.joshi@company.test',
      role: 'employee',
      status: 'active',
      department: { id: id(org.department), name: 'Engineering' },
      manager: { id: id(org.manager), name: 'Vikram Shah' },
      trainer: { id: id(org.trainer), name: 'Asha Verma' },
    });
    expect(body.employeeId).toMatch(/^SF-\d+$/);
    expect(body).not.toHaveProperty('password');
    expect(body).not.toHaveProperty('passwordHash');

    // The first trainer row exists, as an accepted invite makes it.
    const user = await User.findOne({ email: 'neha.joshi@company.test' });
    expect(await TrainerAssignment.countDocuments({ traineeId: user._id, trainerId: org.trainer._id })).toBe(1);

    // The new person logs in.
    const login = await request(app).post('/api/auth/login').send({ email: 'neha.joshi@company.test', password: NEW_PASSWORD }).expect(200);
    expect(login.body.user.role).toBe('employee');

    // The audit log names the action, never the password.
    const audit = await AuditLog.findOne({ action: 'user.create' }).lean();
    expect(audit).toBeTruthy();
    expect(JSON.stringify(audit)).not.toContain(NEW_PASSWORD);

    // A short "account ready" email, without the password.
    const email = await waitFor(() => lastEmailTo('neha.joshi@company.test'));
    expect(email.template).toBe('accountCreatedByAdmin');
    expect(email.text).not.toContain(NEW_PASSWORD);
    expect(email.text).toContain('/login');
  });

  test('a staff account (trainer) drops the trainer field and needs no manager', async () => {
    const admin = await loginAs(app, org.admin);
    const { body } = await admin
      .post('/api/admin/users')
      .send(accountValues({ email: 'new.trainer@company.test', role: 'trainer', managerId: null, trainerId: null }))
      .expect(201);
    expect(body).toMatchObject({ role: 'trainer', manager: null, trainer: null });
  });

  test('the email still works when sending fails: the account stays', async () => {
    setEmailTransportForTests(async () => {
      throw new Error('Brevo is down');
    });
    const admin = await loginAs(app, org.admin);
    await admin.post('/api/admin/users').send(accountValues()).expect(201);
    await request(app).post('/api/auth/login').send({ email: 'neha.joshi@company.test', password: NEW_PASSWORD }).expect(200);
  });

  test('a pending invite for the same email ends: the account replaces it', async () => {
    const admin = await loginAs(app, org.admin);
    const invite = accountValues();
    delete invite.password;
    const { body: created } = await admin.post('/api/invites').send(invite).expect(201);

    await admin.post('/api/admin/users').send(accountValues()).expect(201);
    expect((await Invitation.findById(created.id)).status).toBe('revoked');
  });

  test('409 USER_EXISTS for an email that already has an account', async () => {
    const admin = await loginAs(app, org.admin);
    const { body } = await admin.post('/api/admin/users').send(accountValues({ email: org.trainee.email })).expect(409);
    expect(body.error).toMatchObject({ code: 'USER_EXISTS', field: 'email' });
  });

  test('422 for a weak password, a password with the email in it, and a trainee without a manager', async () => {
    const admin = await loginAs(app, org.admin);

    const weak = await admin.post('/api/admin/users').send(accountValues({ password: 'Password123' })).expect(422);
    expect(weak.body.error.field).toBe('password');

    const withEmail = await admin.post('/api/admin/users').send(accountValues({ password: 'neha.joshi99' })).expect(422);
    expect(withEmail.body.error.field).toBe('password');

    const noManager = await admin.post('/api/admin/users').send(accountValues({ managerId: null })).expect(422);
    expect(noManager.body.error.field).toBe('managerId');

    const short = await admin.post('/api/admin/users').send(accountValues({ password: 'ab1' })).expect(422);
    expect(short.body.error.field).toBe('password');
    expect(await User.exists({ email: 'neha.joshi@company.test' })).toBeNull();
  });

  test('422 for a manager who is not a manager', async () => {
    const admin = await loginAs(app, org.admin);
    const { body } = await admin.post('/api/admin/users').send(accountValues({ managerId: id(org.trainer) })).expect(422);
    expect(body.error.field).toBe('managerId');
  });

  test('only an admin: a manager, a trainer and a trainee get 403; no login gets 401', async () => {
    for (const person of [org.manager, org.trainer, org.trainee]) {
      const agent = await loginAs(app, person);
      await agent.post('/api/admin/users').send(accountValues({ email: `x${person.employeeId}@company.test` })).expect(403);
    }
    await request(app).post('/api/admin/users').send(accountValues()).expect(401);
    expect(await User.exists({ email: 'neha.joshi@company.test' })).toBeNull();
  });
});
