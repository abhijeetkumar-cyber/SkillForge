/**
 * Phase 2: invitations (ADR-011, decision D14).
 */

const request = require('supertest');
const { createApp } = require('../src/app');
const { env } = require('../src/config/env');
const { Invitation, User, TrainerAssignment, Counter } = require('../src/models');
const { setEmailTransportForTests, EmailError } = require('../src/services/email/email.service');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeDepartment, makeUser, loginAs, waitFor, outbox, lastEmailTo, tokenInEmail } = require('./helpers/factories');

let app;
let department;
let admin;
let manager;
let otherManager;
let trainer;

beforeAll(startTestDb);
beforeEach(async () => {
  await clearTestDb();
  outbox.length = 0;
  setEmailTransportForTests(null);
  app = createApp();
  department = await makeDepartment('Engineering');
  admin = await makeUser({ role: 'admin', name: 'Priya Nair' });
  manager = await makeUser({ role: 'manager', name: 'Vikram Shah' });
  otherManager = await makeUser({ role: 'manager', name: 'Anita Desai' });
  trainer = await makeUser({ role: 'trainer', name: 'Asha Verma', managerId: manager._id });
});
afterAll(stopTestDb);

const ids = (value) => String(value._id ?? value);
const traineeInvite = (fields = {}) => ({
  name: 'Rahul Mehta',
  email: 'rahul@test.dev',
  role: 'employee',
  departmentId: ids(department),
  jobTitle: 'Software Engineer',
  managerId: ids(manager),
  trainerId: ids(trainer),
  ...fields,
});
const tokenOf = (invite) => invite.invitePath.split('/').at(-1);
const acceptBody = { password: 'Orchid-4821', confirmPassword: 'Orchid-4821', acceptTerms: true };

describe('creating invites', () => {
  test('admin: 201 with a one-time link, the email is sent, only the token hash is stored', async () => {
    const agent = await loginAs(app, admin);
    const { body: invite } = await agent.post('/api/invites').send(traineeInvite({ email: ' Rahul@Test.dev ' })).expect(201);

    expect(invite).toMatchObject({
      name: 'Rahul Mehta',
      email: 'rahul@test.dev',
      role: 'employee',
      status: 'pending',
      emailStatus: 'sent',
      department: { id: ids(department), name: 'Engineering' },
      manager: { id: ids(manager), name: 'Vikram Shah' },
      trainer: { id: ids(trainer), name: 'Asha Verma' },
      invitedBy: { id: ids(admin), name: 'Priya Nair' },
      permissions: { canCopyLink: true, canRevoke: true, canResend: true },
    });
    expect(invite.invitePath).toMatch(/^\/invite\/[A-Za-z0-9_-]{43}$/);

    const email = lastEmailTo('rahul@test.dev');
    expect(email.subject).toBe('Priya Nair invited you to SkillForge');
    expect(email.text).toContain(`${env.APP_ORIGIN}${invite.invitePath}`);
    expect(email.text).toContain('as a Trainee in Engineering');

    const saved = await Invitation.findById(invite.id);
    expect(saved.tokenHash).not.toBe(tokenOf(invite));
    // The account does NOT exist yet.
    expect(await User.exists({ email: 'rahul@test.dev' })).toBeNull();
  });

  test('the list never has links; a copy link exists only in the create answer', async () => {
    const agent = await loginAs(app, admin);
    await agent.post('/api/invites').send(traineeInvite()).expect(201);
    const { body } = await agent.get('/api/invites').expect(200);
    expect(body.total).toBe(1);
    expect(body.items[0]).toMatchObject({ invitePath: null, permissions: { canCopyLink: false } });
    expect(JSON.stringify(body)).not.toMatch(/tokenHash/);
  });

  test('409 USER_EXISTS and INVITE_EXISTS on the email field', async () => {
    const agent = await loginAs(app, admin);
    const taken = await agent.post('/api/invites').send(traineeInvite({ email: manager.email })).expect(409);
    expect(taken.body.error).toMatchObject({ code: 'USER_EXISTS', field: 'email' });

    await agent.post('/api/invites').send(traineeInvite()).expect(201);
    const again = await agent.post('/api/invites').send(traineeInvite()).expect(409);
    expect(again.body.error).toMatchObject({ code: 'INVITE_EXISTS', field: 'email' });
  });

  test('two invites for one email at the same moment: exactly one is created', async () => {
    const agent = await loginAs(app, admin);
    const results = await Promise.all([1, 2, 3].map(() => agent.post('/api/invites').send(traineeInvite())));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(await Invitation.countDocuments({ email: 'rahul@test.dev', status: 'pending' })).toBe(1);
  });

  test('an EXPIRED pending invite does not block a new one (it is closed)', async () => {
    const agent = await loginAs(app, admin);
    const { body: first } = await agent.post('/api/invites').send(traineeInvite()).expect(201);
    await Invitation.updateOne({ _id: first.id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    await agent.post('/api/invites').send(traineeInvite()).expect(201);
    expect((await Invitation.findById(first.id)).status).toBe('revoked');
  });

  test('admin rules: a trainee needs a manager; only trainees get a trainer; references must be real and active', async () => {
    const agent = await loginAs(app, admin);
    const noManager = await agent.post('/api/invites').send(traineeInvite({ managerId: '' })).expect(422);
    expect(noManager.body.error).toMatchObject({ field: 'managerId', message: 'Choose the trainee’s manager.' });

    const trainerOnTrainer = await agent.post('/api/invites').send(traineeInvite({ role: 'trainer' })).expect(422);
    expect(trainerOnTrainer.body.error.field).toBe('trainerId');

    const notAManager = await agent.post('/api/invites').send(traineeInvite({ managerId: ids(trainer) })).expect(422);
    expect(notAManager.body.error.field).toBe('managerId');

    await User.updateOne({ _id: trainer._id }, { $set: { status: 'deactivated' } });
    const inactiveTrainer = await agent.post('/api/invites').send(traineeInvite()).expect(422);
    expect(inactiveTrainer.body.error.field).toBe('trainerId');

    const badDepartment = await agent.post('/api/invites').send(traineeInvite({ departmentId: ids(admin), trainerId: null })).expect(422);
    expect(badDepartment.body.error.field).toBe('departmentId');

    const badId = await agent.post('/api/invites').send(traineeInvite({ departmentId: 'dep_engineering' })).expect(422);
    expect(badId.body.error.field).toBe('departmentId');
  });

  test('admin: a manager invite drops managerId (the mock rule)', async () => {
    const agent = await loginAs(app, admin);
    const { body } = await agent.post('/api/invites').send(traineeInvite({ role: 'manager', trainerId: null })).expect(201);
    expect(body.manager).toBeNull();
  });
});

describe('managers invite into their own team (D14)', () => {
  test('a trainee invite always gets the manager as managerId, whatever the request says', async () => {
    const agent = await loginAs(app, manager);
    const { body } = await agent.post('/api/invites').send(traineeInvite({ managerId: ids(otherManager) })).expect(201);
    expect(body.manager).toEqual({ id: ids(manager), name: 'Vikram Shah' });
    const noManagerSent = await agent.post('/api/invites').send(traineeInvite({ email: 'b@test.dev', managerId: null })).expect(201);
    expect(noManagerSent.body.manager.id).toBe(ids(manager));
  });

  test('a trainer invite joins the team too', async () => {
    const agent = await loginAs(app, manager);
    const { body } = await agent.post('/api/invites').send(traineeInvite({ role: 'trainer', trainerId: null })).expect(201);
    expect(body.manager.id).toBe(ids(manager));
  });

  test('cannot invite managers or admins', async () => {
    const agent = await loginAs(app, manager);
    for (const role of ['manager', 'admin']) {
      const response = await agent.post('/api/invites').send(traineeInvite({ role, trainerId: null })).expect(422);
      expect(response.body.error).toMatchObject({ field: 'role', message: 'Managers can invite trainees and trainers only.' });
    }
  });

  test('sees, resends and revokes only their own invites (others are 404)', async () => {
    const adminAgent = await loginAs(app, admin);
    const { body: adminInvite } = await adminAgent.post('/api/invites').send(traineeInvite()).expect(201);
    const managerAgent = await loginAs(app, manager);
    const { body: own } = await managerAgent.post('/api/invites').send(traineeInvite({ email: 'own@test.dev' })).expect(201);

    const list = await managerAgent.get('/api/invites').expect(200);
    expect(list.body.items.map((item) => item.id)).toEqual([own.id]);
    await managerAgent.post(`/api/invites/${adminInvite.id}/resend`).expect(404);
    await managerAgent.delete(`/api/invites/${adminInvite.id}`).expect(404);

    // The admin sees everything.
    const all = await adminAgent.get('/api/invites').expect(200);
    expect(all.body.total).toBe(2);
  });

  test('options: a manager can only pick themselves as manager', async () => {
    const managerAgent = await loginAs(app, manager);
    const { body } = await managerAgent.get('/api/invites/options').expect(200);
    expect(body.managers).toEqual([{ id: ids(manager), name: 'Vikram Shah' }]);
    expect(body.trainers).toEqual([{ id: ids(trainer), name: 'Asha Verma' }]);
    expect(body.departments.map((d) => d.name)).toContain('Engineering');

    const adminOptions = await (await loginAs(app, admin)).get('/api/invites/options').expect(200);
    expect(adminOptions.body.managers.map((m) => m.name)).toEqual(['Anita Desai', 'Vikram Shah']);
  });
});

describe('who may use the staff routes', () => {
  test('401 without login; 403 for trainers and trainees', async () => {
    await request(app).get('/api/invites').expect(401);
    await request(app).post('/api/invites').send(traineeInvite()).expect(401);
    const trainee = await makeUser({ role: 'employee', managerId: manager._id });
    for (const user of [trainer, trainee]) {
      const agent = await loginAs(app, user);
      const response = await agent.get('/api/invites').expect(403);
      expect(response.body.error).toMatchObject({ code: 'FORBIDDEN', message: 'Only admins and managers can invite people.' });
      await agent.post('/api/invites').send(traineeInvite()).expect(403);
    }
  });
});

describe('email failures (ADR-011: never undo the invite)', () => {
  test('a Brevo failure keeps the invite, with emailStatus failed; resend can fix it', async () => {
    setEmailTransportForTests(async () => {
      throw new EmailError('Brevo refused the email: 401 unauthorized');
    });
    const agent = await loginAs(app, admin);
    const { body } = await agent.post('/api/invites').send(traineeInvite()).expect(201);
    expect(body).toMatchObject({ status: 'pending', emailStatus: 'failed', permissions: { canCopyLink: true } });
    expect((await Invitation.findById(body.id)).emailError).toContain('401');

    setEmailTransportForTests(null);
    const resent = await agent.post(`/api/invites/${body.id}/resend`).expect(200);
    expect(resent.body.emailStatus).toBe('sent');
  });
});

describe('bulk invites', () => {
  test('each person is checked alone: duplicates and used emails go to failed', async () => {
    const agent = await loginAs(app, admin);
    await agent.post('/api/invites').send(traineeInvite({ email: 'pending@test.dev' })).expect(201);
    const { body } = await agent
      .post('/api/invites/bulk')
      .send({
        people: [
          { name: 'New One', email: 'one@test.dev' },
          { name: 'New One Again', email: 'ONE@test.dev' },
          { name: 'Has Account', email: manager.email },
          { name: 'Has Invite', email: 'pending@test.dev' },
          { name: 'New Two', email: 'two@test.dev' },
        ],
        role: 'employee',
        departmentId: ids(department),
        jobTitle: 'Analyst',
        managerId: ids(manager),
        trainerId: null,
      })
      .expect(201);

    expect(body.created.map((invite) => invite.email)).toEqual(['one@test.dev', 'two@test.dev']);
    expect(body.created.every((invite) => invite.invitePath && invite.emailStatus === 'sent')).toBe(true);
    expect(body.failed.map((f) => [f.email, f.message])).toEqual([
      ['one@test.dev', 'This email is in the list twice.'],
      [manager.email, 'A person with this email already has an account.'],
      ['pending@test.dev', expect.stringContaining('pending invite')],
    ]);
  });

  test('more than 50 people is refused', async () => {
    const agent = await loginAs(app, admin);
    const people = Array.from({ length: 51 }, (_, i) => ({ name: `Person ${i}`, email: `p${i}@test.dev` }));
    const response = await agent
      .post('/api/invites/bulk')
      .send({ people, role: 'trainer', departmentId: ids(department), jobTitle: 'Trainer', managerId: null, trainerId: null })
      .expect(422);
    expect(response.body.error).toMatchObject({ field: 'people', message: 'Invite 50 people or fewer at a time.' });
  });
});

describe('resend and revoke', () => {
  test('resend makes a new link; the old one stops working', async () => {
    const agent = await loginAs(app, admin);
    const { body: first } = await agent.post('/api/invites').send(traineeInvite()).expect(201);
    const { body: resent } = await agent.post(`/api/invites/${first.id}/resend`).expect(200);
    expect(resent.invitePath).not.toBe(first.invitePath);
    expect(resent.resendCount).toBe(1);
    expect(resent.resentAt).toEqual(expect.any(String));
    await request(app).get(`/api/invites/${tokenOf(first)}`).expect(404);
    await request(app).get(`/api/invites/${tokenOf(resent)}`).expect(200);
  });

  test('revoke: the link stops working and the invite leaves the list; used invites cannot be revoked', async () => {
    const agent = await loginAs(app, admin);
    const { body: invite } = await agent.post('/api/invites').send(traineeInvite()).expect(201);
    await agent.delete(`/api/invites/${invite.id}`).expect(204);
    await request(app).get(`/api/invites/${tokenOf(invite)}`).expect(404);
    expect((await agent.get('/api/invites')).body.total).toBe(0);
    await agent.delete(`/api/invites/${invite.id}`).expect(404);
    await agent.post(`/api/invites/${invite.id}/resend`).expect(404);
    await agent.delete('/api/invites/not-an-id').expect(404);

    const { body: used } = await agent.post('/api/invites').send(traineeInvite({ email: 'used@test.dev' })).expect(201);
    await request(app).post(`/api/invites/${tokenOf(used)}/accept`).send(acceptBody).expect(201);
    const response = await agent.delete(`/api/invites/${used.id}`).expect(409);
    expect(response.body.error.code).toBe('INVITE_ALREADY_USED');
    await agent.post(`/api/invites/${used.id}/resend`).expect(409);
  });
});

describe('opening and accepting an invite (no login)', () => {
  async function invite(fields) {
    const agent = await loginAs(app, admin);
    const { body } = await agent.post('/api/invites').send(traineeInvite(fields)).expect(201);
    return body;
  }

  test('GET shows the public details only', async () => {
    const created = await invite();
    const { body } = await request(app).get(`/api/invites/${tokenOf(created)}`).expect(200);
    expect(body).toEqual({
      email: 'rahul@test.dev',
      name: 'Rahul Mehta',
      role: 'employee',
      jobTitle: 'Software Engineer',
      department: { id: ids(department), name: 'Engineering' },
      invitedBy: { id: ids(admin), name: 'Priya Nair' },
      expiresAt: created.expiresAt,
    });
  });

  test('unknown 404, expired 410, used 409 (the mock codes)', async () => {
    await request(app).get(`/api/invites/${'z'.repeat(43)}`).expect(404);
    await request(app).get('/api/invites/short').expect(404);
    const created = await invite();
    await Invitation.updateOne({ _id: created.id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const expired = await request(app).get(`/api/invites/${tokenOf(created)}`).expect(410);
    expect(expired.body.error.code).toBe('INVITE_EXPIRED');
    await request(app).post(`/api/invites/${tokenOf(created)}/accept`).send(acceptBody).expect(410);
  });

  test('accept: creates the active user, the employee id, the trainer history; marks the invite; sends the email', async () => {
    const created = await invite();
    const { body } = await request(app).post(`/api/invites/${tokenOf(created)}/accept`).send(acceptBody).expect(201);
    expect(body.user).toMatchObject({
      email: 'rahul@test.dev',
      role: 'employee',
      status: 'active',
      departmentId: ids(department),
      managerId: ids(manager),
      trainerId: ids(trainer),
      employeeId: expect.stringMatching(/^SF-\d{4}$/),
    });
    expect(body.token).toBeUndefined();
    // Accepting does not log in (the client opens /login).
    expect(body.user.passwordHash).toBeUndefined();

    const savedInvite = await Invitation.findById(created.id);
    expect(savedInvite).toMatchObject({ status: 'accepted' });
    expect(String(savedInvite.acceptedUserId)).toBe(body.user.id);
    expect(await TrainerAssignment.countDocuments({ traineeId: body.user.id, trainerId: trainer._id, isCurrent: true })).toBe(1);

    const welcome = await waitFor(() => outbox.find((m) => m.template === 'accountCreated'));
    expect(welcome.to.email).toBe('rahul@test.dev');

    await request(app).post('/api/auth/login').send({ email: 'rahul@test.dev', password: 'Orchid-4821' }).expect(200);
    const again = await request(app).post(`/api/invites/${tokenOf(created)}/accept`).send(acceptBody).expect(409);
    expect(again.body.error.code).toBe('INVITE_ALREADY_USED');
  });

  test('RACE: the same link accepted 5 times at once makes exactly ONE account', async () => {
    const created = await invite();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => request(app).post(`/api/invites/${tokenOf(created)}/accept`).send(acceptBody)),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(4);
    expect(await User.countDocuments({ email: 'rahul@test.dev' })).toBe(1);
    expect(await TrainerAssignment.countDocuments({})).toBe(1);
  });

  test('ROLLBACK: if the account cannot be created, the invite stays pending and no id is used', async () => {
    const created = await invite();
    // The email gets an account another way after the invite was sent.
    await makeUser({ email: 'rahul@test.dev' });
    const before = (await Counter.findById('employeeId')).seq;
    const response = await request(app).post(`/api/invites/${tokenOf(created)}/accept`).send(acceptBody).expect(409);
    expect(response.body.error.code).toBe('USER_EXISTS');
    expect((await Invitation.findById(created.id)).status).toBe('pending');
    expect((await Counter.findById('employeeId')).seq).toBe(before);
    expect(await TrainerAssignment.countDocuments({})).toBe(0);
  });

  test('accept checks the password, the confirmation and the terms (the form rules)', async () => {
    const created = await invite();
    const path = `/api/invites/${tokenOf(created)}/accept`;
    const weak = await request(app).post(path).send({ ...acceptBody, password: 'abcdefgh', confirmPassword: 'abcdefgh' }).expect(422);
    expect(weak.body.error).toMatchObject({ field: 'password', message: 'Include at least one number.' });
    const mismatch = await request(app).post(path).send({ ...acceptBody, confirmPassword: 'Welcome124' }).expect(422);
    expect(mismatch.body.error.field).toBe('confirmPassword');
    const terms = await request(app).post(path).send({ ...acceptBody, acceptTerms: false }).expect(422);
    expect(terms.body.error).toMatchObject({ field: 'acceptTerms', message: 'Accept the policy to activate your account.' });
    expect((await Invitation.findById(created.id)).status).toBe('pending');
  });

  test('a manager-invited trainer accepts into the manager team', async () => {
    const agent = await loginAs(app, manager);
    const { body } = await agent.post('/api/invites').send(traineeInvite({ role: 'trainer', trainerId: null, email: 'newtrainer@test.dev' })).expect(201);
    const token = tokenInEmail(lastEmailTo('newtrainer@test.dev'), 'invite');
    // A manager never gets the link itself: it is only in the new person's inbox (audit finding M-8).
    expect(body).toMatchObject({ invitePath: null, emailStatus: 'sent', permissions: { canCopyLink: false, canResend: true } });
    const accepted = await request(app).post(`/api/invites/${token}/accept`).send(acceptBody).expect(201);
    expect(accepted.body.user).toMatchObject({ role: 'trainer', managerId: ids(manager), trainerId: null });
  });
});
