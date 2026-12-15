/**
 * Phase 3: departments, teams, roles, settings and the audit log.
 */

const request = require('supertest');
const { createApp } = require('../src/app');
const { Department, Invitation, User, AuditLog, Settings } = require('../src/models');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, makeUser, loginAs } = require('./helpers/factories');

let app;
let org;

beforeAll(startTestDb);
beforeEach(async () => {
  await clearTestDb();
  app = createApp();
  org = await makeOrg();
});
afterAll(stopTestDb);

const id = (doc) => String(doc._id);

describe('departments', () => {
  test('GET /departments: every logged-in role gets [{ id, name }] A to Z', async () => {
    await Department.create({ name: 'analytics' });
    for (const person of [org.admin, org.manager, org.trainer, org.trainee]) {
      const agent = await loginAs(app, person);
      const { body } = await agent.get('/api/departments').expect(200);
      expect(body).toEqual([
        { id: expect.any(String), name: 'analytics' },
        { id: id(org.department), name: 'Engineering' },
      ]);
    }
    await request(app).get('/api/departments').expect(401);
  });

  test('GET /admin/departments: the numbers of each department', async () => {
    await User.updateOne({ _id: org.otherTrainee._id }, { status: 'deactivated' });
    const agent = await loginAs(app, org.admin);
    const { body } = await agent.get('/api/admin/departments').expect(200);
    expect(body.items).toEqual([
      {
        id: id(org.department),
        name: 'Engineering',
        description: '',
        createdAt: expect.any(String),
        userCount: 6, // active people only
        traineeCount: 1,
        managers: expect.arrayContaining([
          { id: id(org.manager), name: 'Vikram Shah' },
          { id: id(org.otherManager), name: 'Anita Desai' },
        ]),
      },
    ]);
  });

  test('create, rename, delete; names are unique with case ignored', async () => {
    const agent = await loginAs(app, org.admin);
    const { body: created } = await agent.post('/api/admin/departments').send({ name: ' Sales ', description: 'Field team' }).expect(201);
    expect(created).toMatchObject({ name: 'Sales', description: 'Field team', userCount: 0, traineeCount: 0, managers: [] });

    const duplicate = await agent.post('/api/admin/departments').send({ name: 'SALES' }).expect(409);
    expect(duplicate.body.error).toEqual({ code: 'DEPARTMENT_EXISTS', message: 'A department with this name already exists.', field: 'name' });
    await agent.patch(`/api/admin/departments/${created.id}`).send({ name: 'engineering' }).expect(409);

    const { body: renamed } = await agent.patch(`/api/admin/departments/${created.id}`).send({ name: 'Sales and Marketing' }).expect(200);
    expect(renamed).toMatchObject({ name: 'Sales and Marketing', description: '' });

    expect((await agent.delete(`/api/admin/departments/${created.id}`).expect(200)).body).toEqual({ id: created.id });
    await agent.delete(`/api/admin/departments/${created.id}`).expect(404);
    expect((await AuditLog.find({ action: /^department\./ })).map((row) => row.action).sort()).toEqual(['department.create', 'department.delete', 'department.update']);
  });

  test('delete refuses a department in use: users and pending invites', async () => {
    const agent = await loginAs(app, org.admin);
    const { body } = await agent.delete(`/api/admin/departments/${id(org.department)}`).expect(409);
    expect(body.error).toMatchObject({ code: 'DEPARTMENT_IN_USE', message: 'Engineering is used by 7 users. Move them first.' });

    const empty = await Department.create({ name: 'Legal' });
    await Invitation.create({
      email: 'new@test.dev', name: 'New Person', role: 'trainer', departmentId: empty._id, jobTitle: 'Coach',
      invitedById: org.admin._id, tokenHash: 'a'.repeat(64), expiresAt: new Date(Date.now() + 86400000),
    });
    expect((await agent.delete(`/api/admin/departments/${id(empty)}`).expect(409)).body.error.message).toBe('Legal is used by 1 invite. Move them first.');
  });

  test('validation and roles', async () => {
    const agent = await loginAs(app, org.admin);
    expect((await agent.post('/api/admin/departments').send({ name: 'A' }).expect(422)).body.error).toMatchObject({ field: 'name', message: 'Enter the department name.' });
    expect((await agent.post('/api/admin/departments').send({ name: 'Legal', description: 'x'.repeat(201) }).expect(422)).body.error.field).toBe('description');
    await agent.patch('/api/admin/departments/nope').send({ name: 'Legal' }).expect(404);
    for (const person of [org.manager, org.trainer, org.trainee]) {
      const other = await loginAs(app, person);
      const res = await other.post('/api/admin/departments').send({ name: 'Legal' }).expect(403);
      expect(res.body.error.message).toBe('Only an admin can manage the organisation.');
    }
  });
});

describe('teams and roles', () => {
  test('GET /admin/teams: each manager with their people; trainees and trainers without a manager are unassigned', async () => {
    const loner = await makeUser({ role: 'trainer', name: 'Lone Trainer', departmentId: org.department._id });
    const agent = await loginAs(app, org.admin);
    const { body } = await agent.get('/api/admin/teams').expect(200);
    expect(body.items.map((team) => [team.manager.name, team.members.map((m) => m.name)])).toEqual([
      ['Anita Desai', ['Ravi Kumar', 'Sara Khan']],
      ['Vikram Shah', ['Asha Verma', 'Rahul Mehta']],
    ]);
    expect(body.items[1].manager).toEqual({ id: id(org.manager), name: 'Vikram Shah', jobTitle: 'Tester', status: 'active', department: 'Engineering' });
    expect(body.items[1].members[1]).toEqual({ id: id(org.trainee), name: 'Rahul Mehta', role: 'employee', jobTitle: 'Tester', status: 'active', employeeId: org.trainee.employeeId });
    expect(body.unassigned.map((person) => person.id)).toEqual([id(loner)]);
  });

  test('GET /admin/roles: the four roles, labels, active counts and permissions', async () => {
    const agent = await loginAs(app, org.admin);
    const { body } = await agent.get('/api/admin/roles').expect(200);
    expect(body.items.map((role) => [role.id, role.label, role.userCount])).toEqual([
      ['employee', 'Trainee', 2],
      ['manager', 'Manager', 2],
      ['trainer', 'Trainer', 2],
      ['admin', 'Admin', 1],
    ]);
    expect(body.items[3].permissions).toContain('Manages departments, teams and roles');
  });
});

describe('settings', () => {
  test('GET: the defaults before anyone saved; PATCH saves, records who, and new invites use it', async () => {
    const agent = await loginAs(app, org.admin);
    expect((await agent.get('/api/settings').expect(200)).body).toEqual({ inviteValidDays: 7, fallingBehindIdleDays: 14, updatedAt: null, updatedBy: null });

    const { body } = await agent.patch('/api/settings').send({ inviteValidDays: 3, fallingBehindIdleDays: 10 }).expect(200);
    expect(body).toEqual({ inviteValidDays: 3, fallingBehindIdleDays: 10, updatedAt: expect.any(String), updatedBy: { id: id(org.admin), name: 'Priya Nair' } });
    expect(await AuditLog.findOne({ action: 'settings.update' })).toMatchObject({ changes: { from: { inviteValidDays: 7 }, to: { inviteValidDays: 3 } } });

    const { body: invite } = await agent
      .post('/api/invites')
      .send({ name: 'New Trainer', email: 'nt@test.dev', role: 'trainer', departmentId: id(org.department), jobTitle: 'Coach' })
      .expect(201);
    const days = (new Date(invite.expiresAt) - new Date(invite.createdAt)) / 86400000;
    expect(Math.round(days)).toBe(3);
  });

  test('422 with the frontend’s messages; numbers only', async () => {
    const agent = await loginAs(app, org.admin);
    const error = async (body) => (await agent.patch('/api/settings').send(body).expect(422)).body.error;
    expect(await error({ inviteValidDays: 0, fallingBehindIdleDays: 14 })).toMatchObject({ field: 'inviteValidDays', message: 'Use 1 day or more.' });
    expect(await error({ inviteValidDays: 31, fallingBehindIdleDays: 14 })).toMatchObject({ message: 'Use 30 days or fewer.' });
    expect(await error({ inviteValidDays: 7.5, fallingBehindIdleDays: 14 })).toMatchObject({ message: 'Enter a whole number.' });
    expect(await error({ inviteValidDays: 7, fallingBehindIdleDays: 2 })).toMatchObject({ field: 'fallingBehindIdleDays', message: 'Use 3 days or more.' });
    expect(await error({ inviteValidDays: '7', fallingBehindIdleDays: 14 })).toMatchObject({ field: 'inviteValidDays' });
    expect((await Settings.getSettings()).inviteValidDays).toBe(7);
  });

  test('admins only', async () => {
    for (const person of [org.manager, org.trainer, org.trainee]) {
      const agent = await loginAs(app, person);
      expect((await agent.get('/api/settings').expect(403)).body.error.message).toBe('Only an admin can see the settings.');
      expect((await agent.patch('/api/settings').send({ inviteValidDays: 3, fallingBehindIdleDays: 10 }).expect(403)).body.error.message).toBe('Only an admin can change the settings.');
    }
  });
});

describe('GET /admin/audit-logs', () => {
  test('newest first, with actor names, filters and pages', async () => {
    const agent = await loginAs(app, org.admin);
    await agent.post('/api/admin/departments').send({ name: 'Legal' }).expect(201);
    await agent.patch('/api/settings').send({ inviteValidDays: 5, fallingBehindIdleDays: 14 }).expect(200);
    await request(app).post('/api/auth/login').send({ email: org.trainee.email, password: 'WrongPass1' }).expect(401);

    const { body } = await agent.get('/api/admin/audit-logs').expect(200);
    expect(body.items.map((row) => row.action)).toEqual(['auth.login.failed', 'settings.update', 'department.create', 'auth.login']);
    expect(body.items[1]).toMatchObject({ actor: { id: id(org.admin), name: 'Priya Nair', role: 'admin' }, target: { type: 'settings', id: 'company' } });
    expect(body.nextCursor).toBeNull();
    // No secrets in any row.
    expect(JSON.stringify(body)).not.toMatch(/WrongPass1|Password123|passwordHash|tokenHash/);

    expect((await agent.get('/api/admin/audit-logs?action=department').expect(200)).body.items.map((r) => r.action)).toEqual(['department.create']);
    expect((await agent.get('/api/admin/audit-logs?action=auth.login').expect(200)).body.items.map((r) => r.action)).toEqual(['auth.login.failed', 'auth.login']);
    expect((await agent.get(`/api/admin/audit-logs?actorId=${id(org.admin)}`).expect(200)).body.items).toHaveLength(3);

    const first = (await agent.get('/api/admin/audit-logs?limit=2').expect(200)).body;
    expect(first.items).toHaveLength(2);
    const second = (await agent.get(`/api/admin/audit-logs?limit=2&cursor=${first.nextCursor}`).expect(200)).body;
    expect(second.items.map((row) => row.action)).toEqual(['department.create', 'auth.login']);
    expect(second.nextCursor).toBeNull();
  });

  test('a deleted actor keeps id and role; bad filters → 422; admins only', async () => {
    const other = await makeUser({ role: 'admin', departmentId: org.department._id });
    await AuditLog.create({ actorId: other._id, actorRole: 'admin', action: 'user.update' });
    await User.deleteOne({ _id: other._id });
    const agent = await loginAs(app, org.admin);
    const { body } = await agent.get('/api/admin/audit-logs?action=user').expect(200);
    expect(body.items[0].actor).toEqual({ id: id(other), name: null, role: 'admin' });

    expect((await agent.get('/api/admin/audit-logs?action=.*').expect(422)).body.error.field).toBe('action');
    expect((await agent.get('/api/admin/audit-logs?limit=500').expect(422)).body.error.field).toBe('limit');
    expect((await agent.get('/api/admin/audit-logs?cursor=abc').expect(422)).body.error.field).toBe('cursor');
    const manager = await loginAs(app, org.manager);
    expect((await manager.get('/api/admin/audit-logs').expect(403)).body.error.message).toBe('Only an admin can see the audit log.');
  });
});
