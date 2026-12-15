/**
 * Phase 3: groups of trainees (/api/groups).
 */

const request = require('supertest');
const { createApp } = require('../src/app');
const { Group, User } = require('../src/models');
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

describe('creating and listing', () => {
  test('a trainer makes a group of their trainees; the list and the group page show it', async () => {
    const agent = await loginAs(app, org.trainer);
    const { body: group } = await agent
      .post('/api/groups')
      .send({ name: ' Full Stack Batch A ', description: 'Autumn intake', memberIds: [id(org.trainee), id(org.trainee)] })
      .expect(201);
    expect(group).toEqual({
      id: expect.any(String),
      name: 'Full Stack Batch A',
      description: 'Autumn intake',
      status: 'active',
      owner: { id: id(org.trainer), name: 'Asha Verma' },
      memberCount: 1, // the repeated id counts once
      courseCount: 0,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });

    expect((await agent.get('/api/groups').expect(200)).body).toEqual({ items: [group] });
    const { body: page } = await agent.get(`/api/groups/${group.id}`).expect(200);
    expect(page.members).toEqual([
      {
        id: id(org.trainee),
        name: 'Rahul Mehta',
        employeeId: org.trainee.employeeId,
        jobTitle: 'Tester',
        department: { id: id(org.department), name: 'Engineering' },
        accountStatus: 'active',
        groupCourseCount: 0,
        groupCompletedCount: 0,
        progressPercent: 0,
      },
    ]);
    expect(page.courses).toEqual([]);
    expect(page.permissions).toEqual({ canEdit: true, canArchive: true, canRestore: false, canAssign: true });
  });

  test('members must be trainees the viewer manages', async () => {
    const trainer = await loginAs(app, org.trainer);
    const bad = async (memberIds) => (await trainer.post('/api/groups').send({ name: 'Batch B', memberIds }).expect(422)).body.error;
    expect(await bad([id(org.otherTrainee)])).toEqual({ code: 'VALIDATION_ERROR', message: 'A group can only have trainees that you manage.', field: 'memberIds' });
    expect(await bad([id(org.manager)])).toMatchObject({ field: 'memberIds' });
    expect(await bad(['not-an-id'])).toMatchObject({ field: 'memberIds' });
    expect(await bad(['64b000000000000000000000'])).toMatchObject({ field: 'memberIds' });

    // A manager: the trainees of the team. An admin: any active trainee.
    const manager = await loginAs(app, org.manager);
    await manager.post('/api/groups').send({ name: 'Team', memberIds: [id(org.trainee)] }).expect(201);
    await manager.post('/api/groups').send({ name: 'Other', memberIds: [id(org.otherTrainee)] }).expect(422);
    const admin = await loginAs(app, org.admin);
    await admin.post('/api/groups').send({ name: 'Everyone', memberIds: [id(org.trainee), id(org.otherTrainee)] }).expect(201);
  });

  test('names are unique per owner (case ignored); another owner may use the same name', async () => {
    const trainer = await loginAs(app, org.trainer);
    await trainer.post('/api/groups').send({ name: 'Batch A' }).expect(201);
    const { body } = await trainer.post('/api/groups').send({ name: 'batch a' }).expect(409);
    expect(body.error).toEqual({ code: 'GROUP_EXISTS', message: 'You already have a group with this name.', field: 'name' });
    const other = await loginAs(app, org.otherTrainer);
    await other.post('/api/groups').send({ name: 'Batch A' }).expect(201);
  });

  test('validation: name length, description length, unknown fields', async () => {
    const agent = await loginAs(app, org.trainer);
    expect((await agent.post('/api/groups').send({ name: 'AB' }).expect(422)).body.error).toMatchObject({ field: 'name', message: 'Enter a group name (3 characters or more).' });
    expect((await agent.post('/api/groups').send({ name: 'Batch', description: 'x'.repeat(501) }).expect(422)).body.error.field).toBe('description');
    expect((await agent.post('/api/groups').send({ name: 'Batch', ownerId: id(org.admin) }).expect(422)).body.error.message).toBe('Unknown field: ownerId.');
  });
});

describe('who sees which group (change the id)', () => {
  test('someone else’s group → 404 for trainers and managers; admins see every group; trainees → 403', async () => {
    const owner = await loginAs(app, org.trainer);
    const { body: group } = await owner.post('/api/groups').send({ name: 'Batch A', memberIds: [id(org.trainee)] }).expect(201);

    for (const person of [org.otherTrainer, org.manager, org.otherManager]) {
      const agent = await loginAs(app, person);
      const res = await agent.get(`/api/groups/${group.id}`).expect(404);
      expect(res.body.error).toEqual({ code: 'GROUP_NOT_FOUND', message: 'This group does not exist, or it is not yours.', field: null });
      await agent.patch(`/api/groups/${group.id}`).send({ name: 'Taken over' }).expect(404);
      await agent.post(`/api/groups/${group.id}/archive`).expect(404);
      expect((await agent.get('/api/groups').expect(200)).body.items).toEqual([]);
    }
    const admin = await loginAs(app, org.admin);
    expect((await admin.get('/api/groups').expect(200)).body.items).toHaveLength(1);
    await admin.get(`/api/groups/${group.id}`).expect(200);

    const trainee = await loginAs(app, org.trainee);
    expect((await trainee.get('/api/groups').expect(403)).body.error.message).toBe('Only staff manage groups.');
    await request(app).get('/api/groups').expect(401);
    await owner.get('/api/groups/not-an-id').expect(404);
  });
});

describe('editing, archiving, restoring', () => {
  test('edit the name and members; archived groups cannot change until restored; the list filters by status', async () => {
    const agent = await loginAs(app, org.manager);
    const extra = await makeUser({ role: 'employee', name: 'Neha Joshi', departmentId: org.department._id, managerId: org.manager._id });
    const { body: group } = await agent.post('/api/groups').send({ name: 'Team A', memberIds: [id(org.trainee)] }).expect(201);

    const { body: edited } = await agent.patch(`/api/groups/${group.id}`).send({ name: 'Team Alpha', memberIds: [id(extra), id(org.trainee)] }).expect(200);
    expect(edited).toMatchObject({ name: 'Team Alpha', description: '', memberCount: 2 });

    const { body: archived } = await agent.post(`/api/groups/${group.id}/archive`).expect(200);
    expect(archived.status).toBe('archived');
    expect((await Group.findById(group.id)).archivedAt).toBeInstanceOf(Date);
    const blocked = await agent.patch(`/api/groups/${group.id}`).send({ name: 'Again' }).expect(409);
    expect(blocked.body.error).toMatchObject({ code: 'GROUP_ARCHIVED', message: 'Restore the group before you change it.' });
    expect((await agent.get(`/api/groups/${group.id}`).expect(200)).body.permissions).toEqual({ canEdit: false, canArchive: false, canRestore: true, canAssign: false });

    expect((await agent.get('/api/groups').expect(200)).body.items).toEqual([]);
    expect((await agent.get('/api/groups?status=archived').expect(200)).body.items).toHaveLength(1);
    expect((await agent.get('/api/groups?status=').expect(200)).body.items).toHaveLength(1);
    expect((await agent.get('/api/groups?search=alp').expect(200)).body.items).toEqual([]);
    expect((await agent.get('/api/groups?status=archived&search=alp').expect(200)).body.items).toHaveLength(1);
    await agent.get('/api/groups?status=deleted').expect(422);

    const { body: restored } = await agent.post(`/api/groups/${group.id}/restore`).expect(200);
    expect(restored.status).toBe('active');
    expect((await Group.findById(group.id)).archivedAt).toBeNull();
  });

  test('a renamed group may not take the name of another group of the same owner', async () => {
    const agent = await loginAs(app, org.trainer);
    await agent.post('/api/groups').send({ name: 'Batch A' }).expect(201);
    const { body: b } = await agent.post('/api/groups').send({ name: 'Batch B' }).expect(201);
    await agent.patch(`/api/groups/${b.id}`).send({ name: 'BATCH A' }).expect(409);
    // Keeping its own name is fine.
    await agent.patch(`/api/groups/${b.id}`).send({ name: 'Batch B', description: 'New' }).expect(200);
  });

  test('a member who moved to another trainer blocks the old trainer’s edit until removed', async () => {
    const agent = await loginAs(app, org.trainer);
    const { body: group } = await agent.post('/api/groups').send({ name: 'Batch A', memberIds: [id(org.trainee)] }).expect(201);
    await User.updateOne({ _id: org.trainee._id }, { trainerId: org.otherTrainer._id });
    await agent.patch(`/api/groups/${group.id}`).send({ name: 'Batch A', memberIds: [id(org.trainee)] }).expect(422);
    await agent.patch(`/api/groups/${group.id}`).send({ name: 'Batch A', memberIds: [] }).expect(200);
  });
});
