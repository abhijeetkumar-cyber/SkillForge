/**
 * Phase 3: the admin's user management (/api/admin/users) and the pickers (/api/users?role=).
 */

const request = require('supertest');
const { createApp } = require('../src/app');
const { User, Session, Group, TrainerAssignment, AuditLog, Course, Counter } = require('../src/models');
const { setEmailTransportForTests } = require('../src/services/email/email.service');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, makeUser, loginAs, waitFor, outbox, lastEmailTo } = require('./helpers/factories');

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

/** The edit form's values for a person, with changes. */
const editValues = (person, changes = {}) => ({
  name: person.name,
  jobTitle: person.jobTitle,
  employeeId: person.employeeId,
  role: person.role,
  departmentId: id(org.department),
  managerId: person.managerId ? String(person.managerId) : null,
  trainerId: person.trainerId ? String(person.trainerId) : null,
  ...changes,
});

describe('GET /admin/users', () => {
  test('admin: every user in the mock shape, A to Z, with counts and delete flags', async () => {
    const agent = await loginAs(app, org.admin);
    const { body } = await agent.get('/api/admin/users').expect(200);

    expect(body.total).toBe(7);
    expect(body.counts).toEqual({ active: 7, deactivated: 0 });
    expect(body.items.map((user) => user.name)).toEqual(['Anita Desai', 'Asha Verma', 'Priya Nair', 'Rahul Mehta', 'Ravi Kumar', 'Sara Khan', 'Vikram Shah']);

    const vikram = body.items.find((user) => user.name === 'Vikram Shah');
    expect(vikram).toEqual({
      id: id(org.manager),
      name: 'Vikram Shah',
      email: org.manager.email,
      employeeId: org.manager.employeeId,
      jobTitle: 'Tester',
      role: 'manager',
      status: 'active',
      department: { id: id(org.department), name: 'Engineering' },
      manager: null,
      trainer: null,
      teamSize: 2,
      traineeCount: null,
      createdAt: expect.any(String),
      permissions: { canDelete: false }, // has a team
    });
    const rahul = body.items.find((user) => user.name === 'Rahul Mehta');
    expect(rahul).toMatchObject({ manager: { id: id(org.manager), name: 'Vikram Shah' }, trainer: { id: id(org.trainer), name: 'Asha Verma' }, teamSize: null, traineeCount: null });
    // A trainee with no history of their own can be deleted.
    expect(rahul.permissions.canDelete).toBe(true);
    expect(body.items.find((user) => user.name === 'Asha Verma')).toMatchObject({ traineeCount: 1, permissions: { canDelete: false } });
    // Never the password hash.
    expect(JSON.stringify(body)).not.toMatch(/passwordHash|\$2[aby]\$/);
  });

  test('filters: role, status, department and search (name, email, employee id, job title); regex characters are plain text', async () => {
    const agent = await loginAs(app, org.admin);
    expect((await agent.get('/api/admin/users?role=trainer').expect(200)).body.items.map((u) => u.name)).toEqual(['Asha Verma', 'Ravi Kumar']);
    expect((await agent.get('/api/admin/users?search=rahul').expect(200)).body.total).toBe(1);
    expect((await agent.get(`/api/admin/users?search=${org.trainee.employeeId.toLowerCase()}`).expect(200)).body.items[0].name).toBe('Rahul Mehta');
    expect((await agent.get('/api/admin/users?search=.*').expect(200)).body.total).toBe(0);
    // Empty filters (?role=&status=) mean "no filter", as the page sends them.
    expect((await agent.get('/api/admin/users?role=&status=&departmentId=&search=').expect(200)).body.total).toBe(7);
    expect((await agent.get(`/api/admin/users?departmentId=${id(org.department)}`).expect(200)).body.total).toBe(7);
    await User.updateOne({ _id: org.trainee._id }, { status: 'deactivated' });
    const { body } = await agent.get('/api/admin/users?status=deactivated').expect(200);
    expect(body.items.map((u) => u.name)).toEqual(['Rahul Mehta']);
    expect(body.counts).toEqual({ active: 6, deactivated: 1 });
  });

  test('bad filters → 422 with the field', async () => {
    const agent = await loginAs(app, org.admin);
    expect((await agent.get('/api/admin/users?role=boss').expect(422)).body.error.field).toBe('role');
    expect((await agent.get('/api/admin/users?departmentId=nope').expect(422)).body.error.field).toBe('departmentId');
  });

  test('401 without a session; 403 for every other role', async () => {
    await request(app).get('/api/admin/users').expect(401);
    for (const person of [org.manager, org.trainer, org.trainee]) {
      const agent = await loginAs(app, person);
      const { body } = await agent.get('/api/admin/users').expect(403);
      expect(body.error).toEqual({ code: 'FORBIDDEN', message: 'Only an admin can manage users.', field: null });
    }
  });
});

describe('PATCH /admin/users/:id', () => {
  test('edits the details and moves a trainee to another team and trainer; the history and audit log follow', async () => {
    const agent = await loginAs(app, org.admin);
    const { body } = await agent
      .patch(`/api/admin/users/${id(org.trainee)}`)
      .send(editValues(org.trainee, { name: ' Rahul M. ', jobTitle: 'Developer', employeeId: 'sf-2001', managerId: id(org.otherManager), trainerId: id(org.otherTrainer) }))
      .expect(200);

    expect(body).toMatchObject({
      name: 'Rahul M.',
      jobTitle: 'Developer',
      employeeId: 'SF-2001',
      manager: { id: id(org.otherManager), name: 'Anita Desai' },
      trainer: { id: id(org.otherTrainer), name: 'Ravi Kumar' },
    });
    const rows = await TrainerAssignment.find({ traineeId: org.trainee._id }).sort({ assignedAt: 1, _id: 1 });
    expect(rows.map((row) => [String(row.trainerId), row.isCurrent])).toEqual([
      [id(org.trainer), false],
      [id(org.otherTrainer), true],
    ]);
    expect(rows[0].endedAt).toBeInstanceOf(Date);

    const audit = await AuditLog.findOne({ action: 'user.update' });
    expect(audit.changes).toMatchObject({ name: { from: 'Rahul Mehta', to: 'Rahul M.' }, trainerId: { from: id(org.trainer), to: id(org.otherTrainer) } });
  });

  test('the form rules: a trainee needs a manager; unknown department, manager or trainer → 422 with the field', async () => {
    const agent = await loginAs(app, org.admin);
    const url = `/api/admin/users/${id(org.trainee)}`;
    const field = async (changes) => (await agent.patch(url).send(editValues(org.trainee, changes)).expect(422)).body.error;

    expect(await field({ managerId: '' })).toMatchObject({ field: 'managerId', message: 'Choose the trainee’s manager.' });
    expect(await field({ employeeId: '1234' })).toMatchObject({ field: 'employeeId', message: 'Use the format SF-1234.' });
    expect(await field({ departmentId: id(org.admin) })).toMatchObject({ field: 'departmentId', message: 'Choose a department from the list.' });
    expect(await field({ managerId: id(org.trainer) })).toMatchObject({ field: 'managerId', message: 'Choose an active manager from the list.' });
    expect(await field({ trainerId: id(org.manager) })).toMatchObject({ field: 'trainerId', message: 'Choose an active trainer from the list.' });
    expect(await field({ isAdmin: true })).toMatchObject({ field: 'isAdmin', message: 'Unknown field: isAdmin.' });
    // A manager cannot be their own manager.
    const self = await agent.patch(`/api/admin/users/${id(org.manager)}`).send(editValues(org.manager, { managerId: id(org.manager) })).expect(422);
    expect(self.body.error.field).toBe('managerId');
  });

  test('409 EMPLOYEE_ID_EXISTS; and the invite counter skips an id typed by hand', async () => {
    const agent = await loginAs(app, org.admin);
    const taken = await agent.patch(`/api/admin/users/${id(org.trainee)}`).send(editValues(org.trainee, { employeeId: org.manager.employeeId })).expect(409);
    expect(taken.body.error).toMatchObject({ code: 'EMPLOYEE_ID_EXISTS', field: 'employeeId' });

    // The next number the counter would give is typed by hand for Rahul ...
    const { seq } = await Counter.findById('employeeId');
    await agent.patch(`/api/admin/users/${id(org.trainee)}`).send(editValues(org.trainee, { employeeId: `SF-${seq + 1}` })).expect(200);
    // ... so the counter skips it.
    expect(await Counter.nextEmployeeId()).toBe(`SF-${seq + 2}`);
  });

  test('role changes keep teams whole: HAS_TEAM, HAS_TRAINEES, OWN_ACCOUNT, LAST_ADMIN', async () => {
    const agent = await loginAs(app, org.admin);
    const roleTo = (person, role, extra = {}) => agent.patch(`/api/admin/users/${id(person)}`).send(editValues(person, { role, ...extra }));

    expect((await roleTo(org.manager, 'trainer').expect(409)).body.error).toMatchObject({
      code: 'HAS_TEAM',
      message: 'Vikram Shah still manages 2 people. Give them another manager first, then change the role.',
    });
    expect((await roleTo(org.trainer, 'manager').expect(409)).body.error.code).toBe('HAS_TRAINEES');
    expect((await roleTo(org.admin, 'manager').expect(409)).body.error.code).toBe('OWN_ACCOUNT');
    // A deactivated admin does not count as "the last admin": the only active admin may change their role.
    const formerAdmin = await makeUser({ role: 'admin', departmentId: org.department._id, status: 'deactivated' });
    await roleTo(formerAdmin, 'trainer').expect(200);
  });

  test('a trainee who becomes a trainer loses their trainer, and the trainer row ends', async () => {
    const agent = await loginAs(app, org.admin);
    const { body } = await agent.patch(`/api/admin/users/${id(org.trainee)}`).send(editValues(org.trainee, { role: 'trainer' })).expect(200);
    expect(body).toMatchObject({ role: 'trainer', trainer: null, traineeCount: 0 });
    expect(await TrainerAssignment.exists({ traineeId: org.trainee._id, isCurrent: true })).toBeNull();
  });

  test('404 for an unknown or malformed id', async () => {
    const agent = await loginAs(app, org.admin);
    await agent.patch('/api/admin/users/64b000000000000000000000').send(editValues(org.trainee)).expect(404);
    const { body } = await agent.patch('/api/admin/users/not-an-id').send(editValues(org.trainee)).expect(404);
    expect(body.error.code).toBe('USER_NOT_FOUND');
  });
});

describe('POST /admin/users/:id/status', () => {
  test('deactivate: every session of the person ends at once; they cannot log in; reactivate sends the email and login works again', async () => {
    const admin = await loginAs(app, org.admin);
    const trainee = await loginAs(app, org.trainee);
    await trainee.get('/api/auth/me').expect(200);

    const { body } = await admin.post(`/api/admin/users/${id(org.trainee)}/status`).send({ status: 'deactivated' }).expect(200);
    expect(body.status).toBe('deactivated');
    expect(await Session.countDocuments({ userId: org.trainee._id })).toBe(0);
    await trainee.get('/api/auth/me').expect(401);
    const login = await request(app).post('/api/auth/login').send({ email: org.trainee.email, password: 'Password123' });
    expect(login.status).toBeGreaterThanOrEqual(400);

    await admin.post(`/api/admin/users/${id(org.trainee)}/status`).send({ status: 'active' }).expect(200);
    const email = await waitFor(() => lastEmailTo(org.trainee.email));
    expect(email.template).toBe('accountReactivated');
    expect(email.subject).toBe('Your SkillForge account is active again');
    await loginAs(app, org.trainee);

    const actions = (await AuditLog.find({ 'target.id': id(org.trainee), action: /^user\./ }).sort({ at: 1 })).map((row) => row.action);
    expect(actions).toEqual(['user.deactivate', 'user.reactivate']);
  });

  test('setting the same status again changes nothing and sends no email', async () => {
    const admin = await loginAs(app, org.admin);
    await admin.post(`/api/admin/users/${id(org.trainee)}/status`).send({ status: 'active' }).expect(200);
    expect(outbox).toHaveLength(0);
    expect(await AuditLog.countDocuments({ action: /^user\./ })).toBe(0);
  });

  test('409 rules: a manager with a team, a trainer with trainees, your own account, the last admin', async () => {
    const admin = await loginAs(app, org.admin);
    const deactivate = (person) => admin.post(`/api/admin/users/${id(person)}/status`).send({ status: 'deactivated' });
    expect((await deactivate(org.manager).expect(409)).body.error.code).toBe('HAS_TEAM');
    expect((await deactivate(org.trainer).expect(409)).body.error.code).toBe('HAS_TRAINEES');
    expect((await deactivate(org.admin).expect(409)).body.error).toMatchObject({ code: 'OWN_ACCOUNT', message: 'You cannot deactivate the account for your own account.' });
    // A trainer whose trainees are all deactivated may go.
    await User.updateOne({ _id: org.trainee._id }, { status: 'deactivated' });
    await deactivate(org.trainer).expect(200);
  });

  test('two active admins: one may deactivate the other; the one left cannot deactivate themselves', async () => {
    const second = await makeUser({ role: 'admin', departmentId: org.department._id });
    const agent = await loginAs(app, second);
    await agent.post(`/api/admin/users/${id(org.admin)}/status`).send({ status: 'deactivated' }).expect(200);
    const { body } = await agent.post(`/api/admin/users/${id(second)}/status`).send({ status: 'deactivated' }).expect(409);
    expect(body.error.code).toBe('OWN_ACCOUNT');
    expect(await User.countDocuments({ role: 'admin', status: 'active' })).toBe(1);
  });

  test('422 for an unknown status', async () => {
    const admin = await loginAs(app, org.admin);
    const { body } = await admin.post(`/api/admin/users/${id(org.trainee)}/status`).send({ status: 'paused' }).expect(422);
    expect(body.error).toMatchObject({ field: 'status', message: 'Choose active or deactivated.' });
  });
});

describe('DELETE /admin/users/:id', () => {
  test('a person with no history is deleted with their sessions, trainer rows and group places', async () => {
    const admin = await loginAs(app, org.admin);
    await loginAs(app, org.trainee);
    await Group.create({ name: 'Batch A', ownerId: org.trainer._id, memberIds: [org.trainee._id, org.otherTrainee._id] });

    const { body } = await admin.delete(`/api/admin/users/${id(org.trainee)}`).expect(200);
    expect(body).toEqual({ id: id(org.trainee) });
    expect(await User.exists({ _id: org.trainee._id })).toBeNull();
    expect(await Session.countDocuments({ userId: org.trainee._id })).toBe(0);
    expect(await TrainerAssignment.countDocuments({ traineeId: org.trainee._id })).toBe(0);
    expect((await Group.findOne({ name: 'Batch A' })).memberIds.map(String)).toEqual([id(org.otherTrainee)]);
    expect(await AuditLog.findOne({ action: 'user.delete' })).toMatchObject({ changes: { email: org.trainee.email, role: 'employee' } });
  });

  test('409 HAS_HISTORY lists the history; the account stays', async () => {
    const admin = await loginAs(app, org.admin);
    await Course.create({ title: 'Security basics', categoryId: 'security', trainerId: org.trainer._id });
    // With an active trainee the answer is HAS_TRAINEES (checked first, as in the mock).
    expect((await admin.delete(`/api/admin/users/${id(org.trainer)}`).expect(409)).body.error.code).toBe('HAS_TRAINEES');
    await User.updateOne({ _id: org.trainee._id }, { status: 'deactivated' });
    const { body } = await admin.delete(`/api/admin/users/${id(org.trainer)}`).expect(409);
    expect(body.error.code).toBe('HAS_HISTORY');
    expect(body.error.message).toBe(
      'Asha Verma has history (own courses, trainees, trainer assignments), so the account cannot be deleted. Deactivate it instead: the history stays and the person cannot log in.',
    );
    expect(await User.exists({ _id: org.trainer._id })).not.toBeNull();
  });

  test('your own account → 409 OWN_ACCOUNT; unknown → 404', async () => {
    const admin = await loginAs(app, org.admin);
    expect((await admin.delete(`/api/admin/users/${id(org.admin)}`).expect(409)).body.error.code).toBe('OWN_ACCOUNT');
    await admin.delete('/api/admin/users/64b000000000000000000000').expect(404);
  });
});

describe('GET /users?role= (the pickers)', () => {
  test('trainers for managers and admins, with trainee counts; managers for admins only', async () => {
    for (const person of [org.admin, org.manager]) {
      const agent = await loginAs(app, person);
      const { body } = await agent.get('/api/users?role=trainer').expect(200);
      expect(body).toEqual({
        items: [
          { id: id(org.trainer), name: 'Asha Verma', jobTitle: 'Tester', department: { id: id(org.department), name: 'Engineering' }, traineeCount: 1 },
          { id: id(org.otherTrainer), name: 'Ravi Kumar', jobTitle: 'Tester', department: { id: id(org.department), name: 'Engineering' }, traineeCount: 1 },
        ],
        total: 2,
      });
    }
    const admin = await loginAs(app, org.admin);
    expect((await admin.get('/api/users?role=manager').expect(200)).body.items.map((m) => m.name)).toEqual(['Anita Desai', 'Vikram Shah']);

    const manager = await loginAs(app, org.manager);
    expect((await manager.get('/api/users?role=manager').expect(403)).body.error.message).toBe('Only an admin can see the list of managers.');
    for (const person of [org.trainer, org.trainee]) {
      const agent = await loginAs(app, person);
      await agent.get('/api/users?role=trainer').expect(403);
    }
  });

  test('deactivated people are not offered; a missing or other role → 422', async () => {
    await User.updateOne({ _id: org.otherTrainer._id }, { status: 'deactivated' });
    const admin = await loginAs(app, org.admin);
    expect((await admin.get('/api/users?role=trainer').expect(200)).body.total).toBe(1);
    expect((await admin.get('/api/users').expect(422)).body.error.field).toBe('role');
    expect((await admin.get('/api/users?role=admin').expect(422)).body.error.field).toBe('role');
  });
});
