/**
 * Phase 3: trainer assignment, trainer history, the workspace staff lists, and
 * the "change the id" tests: a person who edits the id in the address must get
 * 404 (not yours to see) or 403 (your role may not), never someone else's data.
 */

const request = require('supertest');
const { createApp } = require('../src/app');
const { User, TrainerAssignment, AuditLog, Course, Group } = require('../src/models');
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
const assign = (agent, trainee, trainer, instruction) =>
  agent.patch(`/api/users/${id(trainee)}/trainer`).send({ trainerId: id(trainer), ...(instruction === undefined ? {} : { instruction }) });

describe('PATCH /users/:userId/trainer', () => {
  test('the manager changes the trainer of a team trainee: the answer, the user, the history and the audit row', async () => {
    const agent = await loginAs(app, org.manager);
    const { body } = await assign(agent, org.trainee, org.otherTrainer, '  Focus on testing.  ').expect(200);

    expect(body).toEqual({
      id: id(org.trainee),
      trainer: { id: id(org.otherTrainer), name: 'Ravi Kumar' },
      instruction: 'Focus on testing.',
      assignedAt: expect.any(String),
      previousTrainer: { id: id(org.trainer), name: 'Asha Verma' },
    });
    expect(String((await User.findById(org.trainee._id)).trainerId)).toBe(id(org.otherTrainer));
    const rows = await TrainerAssignment.find({ traineeId: org.trainee._id });
    expect(rows.filter((row) => row.isCurrent)).toHaveLength(1);
    expect(await AuditLog.findOne({ action: 'user.trainer.assign' })).toMatchObject({ changes: { trainerId: { from: id(org.trainer), to: id(org.otherTrainer) } } });
  });

  test('the same trainer again: the note changes, no new history row, previousTrainer is null', async () => {
    const agent = await loginAs(app, org.manager);
    const { body } = await assign(agent, org.trainee, org.trainer, 'New note').expect(200);
    expect(body.previousTrainer).toBeNull();
    const rows = await TrainerAssignment.find({ traineeId: org.trainee._id });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ instruction: 'New note', isCurrent: true });
  });

  test('an admin may choose the trainer of any active trainee', async () => {
    const agent = await loginAs(app, org.admin);
    await assign(agent, org.otherTrainee, org.trainer).expect(200);
    await User.updateOne({ _id: org.trainee._id }, { status: 'deactivated' });
    expect((await assign(agent, org.trainee, org.otherTrainer).expect(403)).body.error.message).toBe('You can choose a trainer only for active trainees you manage.');
  });

  test('change the id: another team’s trainee → 404 for a manager; a trainer or trainee → 403 by role', async () => {
    const manager = await loginAs(app, org.manager);
    const { body } = await assign(manager, org.otherTrainee, org.trainer).expect(404);
    expect(body.error).toEqual({ code: 'USER_NOT_FOUND', message: 'This profile does not exist, or you cannot see it.', field: null });
    await assign(manager, { _id: '64b000000000000000000000' }, org.trainer).expect(404);
    await manager.patch('/api/users/not-an-id/trainer').send({ trainerId: id(org.trainer) }).expect(404);
    // The manager's own trainer (a team member, not a trainee): visible, but not a trainee → 403.
    await assign(manager, org.trainer, org.otherTrainer).expect(403);

    for (const person of [org.trainer, org.trainee]) {
      const agent = await loginAs(app, person);
      const res = await assign(agent, org.trainee, org.otherTrainer).expect(403);
      expect(res.body.error.message).toBe('Only the trainee’s manager or an admin can choose the trainer.');
    }
    // Nothing changed.
    expect(String((await User.findById(org.otherTrainee._id)).trainerId)).toBe(id(org.otherTrainer));
  });

  test('422: not an active trainer, a missing trainer, a note over 500 characters', async () => {
    const agent = await loginAs(app, org.manager);
    expect((await assign(agent, org.trainee, org.manager).expect(422)).body.error).toMatchObject({ field: 'trainerId', message: 'Choose a trainer from the list.' });
    await User.updateOne({ _id: org.otherTrainer._id }, { status: 'deactivated' });
    expect((await assign(agent, org.trainee, org.otherTrainer).expect(422)).body.error.field).toBe('trainerId');
    expect((await agent.patch(`/api/users/${id(org.trainee)}/trainer`).send({}).expect(422)).body.error.field).toBe('trainerId');
    expect((await assign(agent, org.trainee, org.trainer, 'x'.repeat(501)).expect(422)).body.error).toMatchObject({ field: 'instruction', message: 'Use 500 characters or fewer.' });
  });

  test('401 without a session', async () => {
    await request(app).patch(`/api/users/${id(org.trainee)}/trainer`).send({ trainerId: id(org.trainer) }).expect(401);
  });
});

describe('GET /users/:userId/trainer-history', () => {
  test('newest first, with who assigned and ended each row', async () => {
    const manager = await loginAs(app, org.manager);
    await assign(manager, org.trainee, org.otherTrainer, 'Second').expect(200);

    const { body } = await manager.get(`/api/users/${id(org.trainee)}/trainer-history`).expect(200);
    expect(body.total).toBe(2);
    expect(body.items[0]).toMatchObject({ trainer: { name: 'Ravi Kumar' }, assignedBy: { name: 'Vikram Shah' }, instruction: 'Second', endedAt: null, endedBy: null, isCurrent: true });
    expect(body.items[1]).toMatchObject({ trainer: { name: 'Asha Verma' }, assignedBy: { name: 'Priya Nair' }, endedBy: { name: 'Vikram Shah' }, isCurrent: false });
    expect(body.items[1].endedAt).toEqual(expect.any(String));
  });

  test('who may read it: admin, the manager, the current trainer; change the id → 404; trainees → 403', async () => {
    const url = (person) => `/api/users/${id(person)}/trainer-history`;
    for (const person of [org.admin, org.manager, org.trainer]) {
      const agent = await loginAs(app, person);
      await agent.get(url(org.trainee)).expect(200);
    }
    for (const person of [org.manager, org.trainer]) {
      const agent = await loginAs(app, person);
      await agent.get(url(org.otherTrainee)).expect(404);
    }
    const trainee = await loginAs(app, org.trainee);
    await trainee.get(url(org.trainee)).expect(403);
  });
});

describe('GET /workspace/staff', () => {
  test('admin: trainers with their numbers, deactivated ones included', async () => {
    await Course.create({ title: 'Git basics', categoryId: 'software-engineering', trainerId: org.trainer._id, status: 'published' });
    await Course.create({ title: 'Draft course', categoryId: 'software-engineering', trainerId: org.trainer._id });
    await Group.create({ name: 'Batch A', ownerId: org.trainer._id, memberIds: [org.trainee._id] });
    const extra = await makeUser({ role: 'trainer', name: 'Zed Old', departmentId: org.department._id, status: 'deactivated' });

    const agent = await loginAs(app, org.admin);
    const { body } = await agent.get('/api/workspace/staff?role=trainer').expect(200);
    expect(body.total).toBe(3);
    expect(body.items[0]).toEqual({
      id: id(org.trainer),
      name: 'Asha Verma',
      email: org.trainer.email,
      jobTitle: 'Tester',
      department: { id: id(org.department), name: 'Engineering' },
      status: 'active',
      traineeCount: 1,
      myTraineeCount: 1,
      courseCount: 1,
      groupCount: 1,
      pendingReviews: 0,
    });
    expect(body.items.at(-1)).toMatchObject({ id: id(extra), status: 'deactivated' });
  });

  test('manager: active trainers only; "my trainees" counts only the manager’s team', async () => {
    await makeUser({ role: 'trainer', name: 'Zed Old', departmentId: org.department._id, status: 'deactivated' });
    const agent = await loginAs(app, org.manager);
    const { body } = await agent.get('/api/workspace/staff').expect(200);
    expect(body.items.map((row) => [row.name, row.traineeCount, row.myTraineeCount])).toEqual([
      ['Asha Verma', 1, 1],
      ['Ravi Kumar', 1, 0],
    ]);
  });

  test('managers list: admins only, with team size and trainee count', async () => {
    const admin = await loginAs(app, org.admin);
    const { body } = await admin.get('/api/workspace/staff?role=manager').expect(200);
    expect(body.items.map((row) => [row.name, row.teamSize, row.traineeCount])).toEqual([
      ['Anita Desai', 2, 1],
      ['Vikram Shah', 2, 1],
    ]);
    const manager = await loginAs(app, org.manager);
    expect((await manager.get('/api/workspace/staff?role=manager').expect(403)).body.error.message).toBe('Only an admin can see the list of managers.');
    for (const person of [org.trainer, org.trainee]) {
      const agent = await loginAs(app, person);
      await agent.get('/api/workspace/staff?role=trainer').expect(403);
    }
  });
});
