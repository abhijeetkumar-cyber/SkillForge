/**
 * Phase 8: notifications (GET /api/notifications, /unread-count, POST /:id/read, /read-all) and the
 * daily jobs (due-soon and overdue reminders, the clean-up of unfinished uploads and old invitations).
 * Each training email also makes a notification; the jobs never send the same reminder twice.
 */

const { createApp } = require('../src/app');
const { Notification, Enrollment, File, Invitation, User } = require('../src/models');
const { runDailyJobs } = require('../src/jobs');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, loginAs, waitFor, outbox, lastEmailTo } = require('./helpers/factories');
const { makePublishedCourse } = require('./helpers/courses');
const { todayText, addDaysText } = require('../src/utils/dates');

let app;
let org;
let trainer;
let trainee;
let course;

const DAY_MS = 24 * 60 * 60 * 1000;
const inDays = (days) => addDaysText(todayText('Asia/Kolkata'), days);

beforeAll(startTestDb);
beforeEach(async () => {
  await clearTestDb();
  outbox.length = 0;
  app = createApp();
  org = await makeOrg();
  trainer = await loginAs(app, org.trainer);
  course = await makePublishedCourse(trainer, { title: 'Git Basics' });
  trainee = await loginAs(app, org.trainee);
});
afterAll(stopTestDb);

const assign = (dueDate = '') => trainer.post(`/api/users/${org.trainee._id}/enrollments`).send({ courseId: course.courseId, dueDate }).expect(201);
const runJobs = async () => (await (await loginAs(app, org.admin)).post('/api/admin/jobs/run').expect(200)).body;

describe('notifications', () => {
  test('an assignment makes a notification with its email; read one, read all', async () => {
    await assign();
    const row = await waitFor(() => Notification.findOne({ userId: org.trainee._id }).lean());
    expect(row).toMatchObject({ type: 'course-assigned', title: 'New course: Git Basics', link: '/path', email: { status: 'sent' } });
    expect(lastEmailTo(org.trainee.email).subject).toBe('New course: Git Basics');

    const { body } = await trainee.get('/api/notifications').expect(200);
    expect(body).toEqual({
      items: [{ id: String(row._id), type: 'course-assigned', title: 'New course: Git Basics', body: 'Asha Verma assigned you "Git Basics".', link: '/path', readAt: null, createdAt: expect.any(String) }],
      unreadCount: 1,
      nextCursor: null,
    });
    expect((await trainee.get('/api/notifications/unread-count').expect(200)).body).toEqual({ count: 1 });

    // Another person's notification answers 404, the same as one that does not exist.
    await trainer.post(`/api/notifications/${row._id}/read`).expect(404);
    await trainee.post('/api/notifications/not-an-id/read').expect(404);
    const { body: read } = await trainee.post(`/api/notifications/${row._id}/read`).expect(200);
    expect(read.readAt).toEqual(expect.any(String));
    // Reading again keeps the first date.
    expect((await trainee.post(`/api/notifications/${row._id}/read`).expect(200)).body.readAt).toBe(read.readAt);
    expect((await trainee.get('/api/notifications?status=unread').expect(200)).body.items).toEqual([]);

    await Notification.updateMany({}, { $set: { readAt: null } });
    expect((await trainee.post('/api/notifications/read-all').expect(200)).body).toEqual({ updated: 1 });
    expect((await trainee.get('/api/notifications/unread-count').expect(200)).body.count).toBe(0);
    await require('supertest')(app).get('/api/notifications').expect(401);
  });

  test('pages with a cursor; the query checks', async () => {
    await Notification.insertMany(Array.from({ length: 5 }, (_, index) => ({ userId: org.trainee._id, type: 'overdue', title: `Item ${index}` })));
    const first = (await trainee.get('/api/notifications?limit=3').expect(200)).body;
    expect(first.items.map((item) => item.title)).toEqual(['Item 4', 'Item 3', 'Item 2']);
    const second = (await trainee.get(`/api/notifications?limit=3&cursor=${first.nextCursor}`).expect(200)).body;
    expect(second.items.map((item) => item.title)).toEqual(['Item 1', 'Item 0']);
    expect(second.nextCursor).toBeNull();
    expect((await trainee.get('/api/notifications?cursor=abc').expect(422)).body.error.field).toBe('cursor');
    expect((await trainee.get('/api/notifications?limit=500').expect(422)).body.error).toMatchObject({ field: 'limit', message: 'Use a number from 1 to 50.' });
  });

  test('a new trainer: the trainer and the trainee each get a notification', async () => {
    const manager = await loginAs(app, org.manager);
    const helper = await require('./helpers/factories').makeUser({ role: 'trainer', name: 'Neha Iyer', departmentId: org.department._id, managerId: org.manager._id });
    await manager.patch(`/api/users/${org.trainee._id}/trainer`).send({ trainerId: String(helper._id), instruction: 'Start with Git.' }).expect(200);
    const forTrainer = await waitFor(() => Notification.findOne({ userId: helper._id }).lean());
    expect(forTrainer).toMatchObject({ type: 'trainee-assigned', title: 'New trainee: Rahul Mehta', link: `/workspace/trainees/${org.trainee._id}` });
    expect(forTrainer.body).toContain('Note: Start with Git.');
    expect(await waitFor(() => Notification.findOne({ userId: org.trainee._id, type: 'trainer-assigned' }).lean())).toMatchObject({ title: 'Your trainer is now Neha Iyer' });
  });

  test('a failed email is saved on the notification and does not undo the assignment', async () => {
    const { setEmailTransportForTests } = require('../src/services/email/email.service');
    setEmailTransportForTests(async () => {
      throw new Error('Brevo said no');
    });
    try {
      await assign();
      const row = await waitFor(() => Notification.findOne({ userId: org.trainee._id, 'email.status': 'failed' }).lean());
      expect(row.email.error).toBe('Brevo said no');
      expect(await Enrollment.countDocuments({ userId: org.trainee._id })).toBe(1);
    } finally {
      setEmailTransportForTests(null);
    }
  });
});

describe('the reminder job', () => {
  test('due soon once, then overdue once; never twice', async () => {
    await assign(inDays(3));
    await waitFor(() => Notification.findOne({ userId: org.trainee._id }));
    outbox.length = 0;

    expect((await runJobs()).reminders).toEqual({ dueSoon: 1, overdue: 0 });
    expect(lastEmailTo(org.trainee.email).subject).toBe('Due in 3 days: Git Basics');
    expect(await Notification.findOne({ type: 'due-soon' }).lean()).toMatchObject({ title: 'Due in 3 days: Git Basics', link: `/courses/${course.courseId}`, email: { status: 'sent' } });
    // The job runs every hour: nothing new.
    expect((await runJobs()).reminders).toEqual({ dueSoon: 0, overdue: 0 });
    expect(outbox).toHaveLength(1);

    // The due date passed: one overdue reminder.
    await Enrollment.updateOne({ userId: org.trainee._id }, { $set: { dueDate: new Date(Date.now() - 2 * DAY_MS) } });
    expect((await runJobs()).reminders).toEqual({ dueSoon: 0, overdue: 1 });
    expect(lastEmailTo(org.trainee.email).subject).toBe('Overdue: Git Basics');
    expect((await runJobs()).reminders).toEqual({ dueSoon: 0, overdue: 0 });
  });

  test('no reminder for a completed course, a far due date, or a deactivated trainee; only admins run the jobs', async () => {
    await assign(inDays(30));
    expect((await runJobs()).reminders).toEqual({ dueSoon: 0, overdue: 0 });
    await Enrollment.updateOne({ userId: org.trainee._id }, { $set: { dueDate: new Date(Date.now() - DAY_MS), completedAt: new Date() } });
    expect((await runJobs()).reminders).toEqual({ dueSoon: 0, overdue: 0 });
    await Enrollment.updateOne({ userId: org.trainee._id }, { $set: { completedAt: null } });
    await User.updateOne({ _id: org.trainee._id }, { $set: { status: 'deactivated' } });
    expect((await runJobs()).reminders).toEqual({ dueSoon: 0, overdue: 0 });

    await trainer.post('/api/admin/jobs/run').expect(403);
  });

  test('reminders wait for 09:00 on the company clock; the clean-up runs at any hour', async () => {
    await assign(inDays(1));
    // 03:00 in India is 21:30 UTC the day before.
    const early = new Date(`${inDays(0)}T03:00:00+05:30`);
    expect((await runDailyJobs({ now: early })).reminders).toBeNull();
    const late = new Date(`${inDays(0)}T10:00:00+05:30`);
    expect((await runDailyJobs({ now: late })).reminders).toEqual({ dueSoon: 1, overdue: 0 });
  });
});

describe('the clean-up jobs', () => {
  test('unfinished uploads older than 24 hours are deleted; newer ones stay', async () => {
    const make = (name) => File.create({ storageKey: `files/${name}`, name, mimeType: 'application/pdf', size: 10, kind: 'file', uploadedById: org.trainer._id });
    const old = await make('old.pdf');
    const fresh = await make('fresh.pdf');
    await File.collection.updateOne({ _id: old._id }, { $set: { createdAt: new Date(Date.now() - 30 * 60 * 60 * 1000) } });
    expect((await runJobs()).uploadsDeleted).toBe(1);
    expect((await File.findById(old._id).lean()).status).toBe('deleted');
    expect((await File.findById(fresh._id).lean()).status).toBe('pending');
  });

  test('revoked and expired invitations are deleted 30 days later', async () => {
    const base = { name: 'New Person', role: 'employee', departmentId: org.department._id, jobTitle: 'Analyst', invitedById: org.admin._id, managerId: org.manager._id };
    const ago = (days) => new Date(Date.now() - days * DAY_MS);
    await Invitation.create([
      { ...base, email: 'a@example.com', tokenHash: 'a', status: 'revoked', revokedAt: ago(40), expiresAt: ago(35) },
      { ...base, email: 'b@example.com', tokenHash: 'b', status: 'pending', expiresAt: ago(31) },
      { ...base, email: 'c@example.com', tokenHash: 'c', status: 'pending', expiresAt: ago(5) },
      { ...base, email: 'd@example.com', tokenHash: 'd', status: 'accepted', expiresAt: ago(60) },
    ]);
    expect((await runJobs()).invitesDeleted).toBe(2);
    expect((await Invitation.find().sort({ email: 1 }).lean()).map((row) => row.email)).toEqual(['c@example.com', 'd@example.com']);
  });
});
