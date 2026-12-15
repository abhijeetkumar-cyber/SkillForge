/**
 * Phase 8: supervision (GET /api/supervision, /api/users/:id/activity, /api/trainer/overview),
 * the workspace overview (GET /api/workspace/overview) and the reports (GET /api/reports).
 * The scope rules (manager: team, trainer: trainees, admin: all), "falling behind" and the
 * numbers that the pages show.
 */

const { createApp } = require('../src/app');
const { Enrollment, Settings } = require('../src/models');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, loginAs } = require('./helpers/factories');
const { makePublishedCourse } = require('./helpers/courses');
const { todayText, addDaysText } = require('../src/utils/dates');
const L = require('./helpers/learning');

let app;
let org;
let trainer;
let manager;
let lab;
let git;

const DAY_MS = 24 * 60 * 60 * 1000;
const inDays = (days) => addDaysText(todayText('Asia/Kolkata'), days);

beforeAll(startTestDb);
beforeEach(async () => {
  await clearTestDb();
  app = createApp();
  org = await makeOrg();
  trainer = await loginAs(app, org.trainer);
  manager = await loginAs(app, org.manager);
  // Rahul (team of Vikram, trainer Asha) has Learning Lab, due in 3 days.
  lab = await L.makeLab(app, trainer);
  await manager.post(`/api/users/${org.trainee._id}/enrollments`).send({ courseId: lab.courseId, dueDate: inDays(3) }).expect(201);
  // Sara (team of Anita, trainer Ravi) has Git Basics, no due date.
  git = await makePublishedCourse(trainer, { title: 'Git Basics' });
  await (await loginAs(app, org.otherTrainer)).post(`/api/users/${org.otherTrainee._id}/enrollments`).send({ courseId: git.courseId }).expect(201);
});
afterAll(stopTestDb);

const names = (rows) => rows.map((row) => row.name);

describe('the Trainees page (supervision)', () => {
  test('each role sees its own trainees; trainees cannot use it', async () => {
    const admin = await loginAs(app, org.admin);
    expect(names((await admin.get('/api/supervision').expect(200)).body.items)).toEqual(['Rahul Mehta', 'Sara Khan']);
    // The manager's team has a trainer too (Asha): only trainees are listed.
    expect(names((await manager.get('/api/supervision').expect(200)).body.items)).toEqual(['Rahul Mehta']);
    expect(names((await trainer.get('/api/supervision').expect(200)).body.items)).toEqual(['Rahul Mehta']);
    expect(names((await (await loginAs(app, org.otherTrainer)).get('/api/supervision').expect(200)).body.items)).toEqual(['Sara Khan']);
    const forbidden = await (await loginAs(app, org.trainee)).get('/api/supervision').expect(403);
    expect(forbidden.body.error.message).toBe('Only managers, trainers and admins can see trainee progress.');
  });

  test('a row has the numbers of the page; the deadlines and the filter menus', async () => {
    const { body } = await manager.get('/api/supervision').expect(200);
    expect(body.items[0]).toMatchObject({
      name: 'Rahul Mehta',
      accountStatus: 'active',
      department: { name: 'Engineering' },
      manager: { name: 'Vikram Shah' },
      trainer: { name: 'Asha Verma' },
      activeCourses: 1,
      completedCourses: 0,
      totalCourses: 1,
      overdueCourses: 0,
      progressPercent: 0,
      pendingTasks: 4,
      pendingReviews: 0,
      status: 'not-started',
      statusLabel: 'Not started',
      currentCourse: { id: lab.courseId, title: 'Learning Lab' },
      pathCompleted: 0,
      pathTotal: 1,
    });
    // Fields that are only for the services never leave the server.
    expect(body.items[0]).not.toHaveProperty('courseIds');
    expect(body.items[0]).not.toHaveProperty('enrollments');
    expect(body.totals).toEqual({ trainees: 1, activelyLearning: 0, fallingBehind: 0, completed: 0, pendingAssessments: 0, upcomingDeadlines: 1 });
    expect(body.upcomingDeadlines).toEqual([expect.objectContaining({ trainee: { id: String(org.trainee._id), name: 'Rahul Mehta' }, course: { id: lab.courseId, title: 'Learning Lab' }, isOverdue: false, progressPercent: 0 })]);
    expect(body.filters.courses).toEqual([{ id: lab.courseId, name: 'Learning Lab' }]);
    expect(body.filters.trainers).toEqual([{ id: String(org.trainer._id), name: 'Asha Verma' }]);

    // Started: "Actively learning", with progress.
    const traineeAgent = await loginAs(app, org.trainee);
    await L.finishLesson(traineeAgent, org.trainee, lab);
    const { body: after } = await manager.get('/api/supervision').expect(200);
    expect(after.items[0]).toMatchObject({ status: 'learning', progressPercent: 25, pendingTasks: 3, lastActivityAt: expect.any(String) });
  });

  test('falling behind: overdue, or no activity for the admin\'s number of days', async () => {
    // Assigned 20 days ago, never started: idle for more than 14 days.
    await Enrollment.updateOne({ userId: org.trainee._id }, { $set: { assignedAt: new Date(Date.now() - 20 * DAY_MS) } });
    let row = (await manager.get('/api/supervision').expect(200)).body.items[0];
    expect(row).toMatchObject({ status: 'falling-behind', statusReason: 'No activity in Learning Lab for 14+ days' });
    // The admin's setting decides: 30 days.
    await Settings.updateOne({}, { $set: { fallingBehindIdleDays: 30 } }, { upsert: true });
    row = (await manager.get('/api/supervision').expect(200)).body.items[0];
    expect(row.status).toBe('not-started');
    // Overdue always counts.
    await Enrollment.updateOne({ userId: org.trainee._id }, { $set: { dueDate: new Date(Date.now() - 2 * DAY_MS) } });
    const { body } = await manager.get('/api/supervision?status=falling-behind').expect(200);
    expect(body.items).toEqual([expect.objectContaining({ statusReason: 'Learning Lab is overdue', overdueCourses: 1 })]);
    expect(body.totals.fallingBehind).toBe(1);
    expect(body.upcomingDeadlines[0].isOverdue).toBe(true);
  });

  test('the filters and their checks', async () => {
    const admin = await loginAs(app, org.admin);
    expect(names((await admin.get('/api/supervision?search=sara').expect(200)).body.items)).toEqual(['Sara Khan']);
    expect(names((await admin.get(`/api/supervision?courseId=${lab.courseId}`).expect(200)).body.items)).toEqual(['Rahul Mehta']);
    expect(names((await admin.get(`/api/supervision?trainerId=${org.otherTrainer._id}`).expect(200)).body.items)).toEqual(['Sara Khan']);
    // The menus list every value of the viewer's trainees, also when a filter hides some rows.
    expect((await admin.get('/api/supervision?search=sara').expect(200)).body.filters.courses).toHaveLength(2);
    expect((await admin.get('/api/supervision?status=sleeping').expect(422)).body.error).toMatchObject({ field: 'status', message: 'Choose a status.' });
  });
});

describe('the Activity tab and the trainer overview', () => {
  test('the history of a trainee, newest first; 404 outside the scope', async () => {
    const traineeAgent = await loginAs(app, org.trainee);
    await L.finishLesson(traineeAgent, org.trainee, lab);
    const { body } = await trainer.get(`/api/users/${org.trainee._id}/activity`).expect(200);
    expect(body.items.map((item) => [item.type, item.title])).toEqual([
      ['activity', 'Lesson: Read me'],
      ['assigned', 'Assigned Learning Lab'],
    ]);
    expect(body.items[1].detail).toBe('By Vikram Shah');
    // The trainee sees their own history; another manager does not.
    await traineeAgent.get(`/api/users/${org.trainee._id}/activity`).expect(200);
    await (await loginAs(app, org.otherManager)).get(`/api/users/${org.trainee._id}/activity`).expect(404);
  });

  test('the trainer overview counts the trainer\'s courses, trainees and work to review', async () => {
    const { body } = await trainer.get('/api/trainer/overview').expect(200);
    expect(body).toMatchObject({ courses: { total: 2, draft: 0, published: 2, archived: 0 }, trainees: 1, assignedTrainees: 2, pendingSubmissions: 0, fallingBehind: [] });
    expect(body.recentCourses.map((course) => course.title)).toEqual(['Git Basics', 'Learning Lab']);
    await manager.get('/api/trainer/overview').expect(403);
  });
});

describe('the workspace overview', () => {
  test('one shape per role; trainees cannot use it', async () => {
    const admin = await loginAs(app, org.admin);
    const { body: adminView } = await admin.get('/api/workspace/overview').expect(200);
    expect(adminView.role).toBe('admin');
    expect(adminView.counts).toEqual({
      users: 7,
      trainees: 2,
      trainers: 2,
      managers: 2,
      courses: 2,
      publishedCourses: 2,
      activePaths: 2,
      pendingInvites: 0,
      completionPercent: 0,
      overdue: 0,
      pendingReviews: 0,
      deactivated: 0,
    });
    expect(adminView.deadlines).toEqual([expect.objectContaining({ course: { id: lab.courseId, title: 'Learning Lab' }, isOverdue: false })]);
    expect(adminView.deadlines[0]).not.toHaveProperty('progressPercent');

    const { body: managerView } = await manager.get('/api/workspace/overview').expect(200);
    expect(managerView.counts).toEqual({ trainees: 1, trainers: 1, activeCourses: 1, behindSchedule: 0, upcomingDeadlines: 1, completedCourses: 0, pendingAssessments: 0 });

    const { body: trainerView } = await trainer.get('/api/workspace/overview').expect(200);
    expect(trainerView.counts).toEqual({ trainees: 1, groups: 0, courses: 2, publishedCourses: 2, activePaths: 1, pendingReviews: 0 });

    await (await loginAs(app, org.trainee)).get('/api/workspace/overview').expect(403);

    // A deactivated trainee leaves the overview's rows (active paths, needs attention).
    await require('../src/models').User.updateOne({ _id: org.otherTrainee._id }, { $set: { status: 'deactivated' } });
    expect((await admin.get('/api/workspace/overview').expect(200)).body.counts).toMatchObject({ trainees: 1, activePaths: 1, deactivated: 1 });
  });

  test('needs attention and recent submissions follow the scope', async () => {
    const traineeAgent = await loginAs(app, org.trainee);
    await L.reachAssignment(traineeAgent, org.trainee, lab);
    await L.complete(traineeAgent, lab.assignmentId, { text: L.GOOD_ANSWER }).expect(200);
    const { body } = await trainer.get('/api/workspace/overview').expect(200);
    expect(body.counts.pendingReviews).toBe(1);
    expect(body.recentSubmissions).toEqual([expect.objectContaining({ trainee: { id: String(org.trainee._id), name: 'Rahul Mehta' }, course: { id: lab.courseId, title: 'Learning Lab' }, status: 'pending', attempt: 1 })]);
    expect(body.needsAttention).toEqual([expect.objectContaining({ name: 'Rahul Mehta', pendingReviews: 1 })]);
    const { body: other } = await (await loginAs(app, org.otherTrainer)).get('/api/workspace/overview').expect(200);
    expect(other.recentSubmissions).toEqual([]);
    expect(other.counts.pendingReviews).toBe(0);
  });
});

describe('the reports', () => {
  test('the tables of the admin, the filters, and the scope of a manager', async () => {
    const admin = await loginAs(app, org.admin);
    const { body } = await admin.get('/api/reports').expect(200);
    expect(body.totals).toEqual({ trainees: 2, assigned: 2, completed: 0, completionPercent: 0, overdue: 0, fallingBehind: 0, pendingReviews: 0 });
    expect(body.courses.map((row) => [row.title, row.assigned, row.notStarted])).toEqual([
      ['Git Basics', 1, 1],
      ['Learning Lab', 1, 1],
    ]);
    expect(body.departments).toEqual([{ id: String(org.department._id), name: 'Engineering', trainees: 2, assigned: 2, completed: 0, overdue: 0, completionPercent: 0 }]);
    expect(body.trainers.map((row) => [row.name, row.trainees])).toEqual([
      ['Asha Verma', 1],
      ['Ravi Kumar', 1],
    ]);
    expect(body.filters.statuses).toHaveLength(5);

    // Rahul has both courses: the course filter keeps him, with Git Basics only.
    await trainer.post(`/api/users/${org.trainee._id}/enrollments`).send({ courseId: git.courseId }).expect(201);
    const { body: filtered } = await admin.get(`/api/reports?courseId=${git.courseId}`).expect(200);
    expect(filtered.totals).toMatchObject({ trainees: 2, assigned: 2 });
    expect(filtered.courses.map((row) => row.title)).toEqual(['Git Basics']);

    const { body: team } = await manager.get('/api/reports').expect(200);
    expect(team.trainees.map((row) => row.name)).toEqual(['Rahul Mehta']);
    await (await loginAs(app, org.trainee)).get('/api/reports').expect(403);
  });

  test('a completed course: the completion rate and the average score', async () => {
    const traineeAgent = await loginAs(app, org.trainee);
    await L.reachAssignment(traineeAgent, org.trainee, lab);
    const { body: done } = await L.complete(traineeAgent, lab.assignmentId, { text: L.GOOD_ANSWER }).expect(200);
    await trainer.post(`/api/submissions/${done.submission.id}/review`).send({ decision: 'passed', marks: 9 }).expect(200);
    const { body } = await manager.get('/api/reports').expect(200);
    expect(body.totals).toMatchObject({ completed: 1, completionPercent: 100 });
    expect(body.courses[0]).toMatchObject({ title: 'Learning Lab', completed: 1, completionPercent: 100, averageScore: 100 });
    expect(body.trainees[0]).toMatchObject({ status: 'completed', statusLabel: 'All completed', progressPercent: 100 });
  });
});
