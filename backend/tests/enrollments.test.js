/**
 * Phase 6: course assignments (/api/users/:id/enrollments, /api/enrollments/bulk,
 * /api/assignable-*, /api/courses/:id/assignments, /api/assignments), their emails,
 * and the rules that now see real assignments (course status and delete, user delete,
 * course files for trainees, the trainer emails).
 */

const { createApp } = require('../src/app');
const { Enrollment, LearningPath, User } = require('../src/models');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, makeUser, loginAs, waitFor, outbox, lastEmailTo } = require('./helpers/factories');
const { BASE, makePublishedCourse, makeReadyCourse } = require('./helpers/courses');
const { uploadFile } = require('./helpers/files');
const { dayText, dueIso, startIso } = require('./helpers/dates');

let app;
let org;
let trainer; // agent of org.trainer
let git; // a published course of org.trainer

beforeAll(startTestDb);
beforeEach(async () => {
  await clearTestDb();
  outbox.length = 0;
  app = createApp();
  org = await makeOrg();
  trainer = await loginAs(app, org.trainer);
  git = await makePublishedCourse(trainer, { title: 'Git Basics' });
});
afterAll(stopTestDb);

const id = (doc) => String(doc._id);
const assignTo = (agent, trainee, body) => agent.post(`/api/users/${id(trainee)}/enrollments`).send(body);
const emailsTo = (email) => outbox.filter((message) => message.to.email === email);

describe('assign one course (Add Course)', () => {
  test('the manager assigns a course: the enrollment, the path entry and one email', async () => {
    const manager = await loginAs(app, org.manager);
    const start = dayText(1);
    const due = dayText(10);
    const { body } = await assignTo(manager, org.trainee, { courseId: git.courseId, startDate: start, dueDate: due, priority: 'high', instructions: ' Start with chapter 1. ' }).expect(201);
    expect(body).toEqual({
      id: expect.any(String),
      course: { id: git.courseId, title: 'Git Basics', categoryId: 'software-engineering', lessonCount: 3, durationMinutes: 90, trainer: { id: id(org.trainer), name: 'Asha Verma' } },
      source: 'manager',
      assignedBy: { id: id(org.manager), name: 'Vikram Shah', role: 'manager' },
      assignedAt: expect.any(String),
      // The end and the start of those days in the company's time zone (Asia/Kolkata).
      dueDate: dueIso(due),
      startDate: startIso(start),
      status: 'not-started',
      isOverdue: false,
      isDueSoon: false,
      completedLessonCount: 0,
      progressPercent: 0,
      awaitingReview: false,
      priority: 'high',
      instructions: 'Start with chapter 1.',
      startedAt: null,
      completedAt: null,
      lastActivityAt: null,
      quizScore: null,
    });
    expect(dueIso(due)).toMatch(/T18:29:59\.999Z$/);

    // The course went to the end of the trainee's path.
    const path = await LearningPath.findOne({ traineeId: org.trainee._id }).lean();
    expect(path.name).toBe("Rahul's learning path");
    expect(path.entries.map((entry) => String(entry.courseId))).toEqual([git.courseId]);

    // One email to the trainee, with the course, its due date and the note.
    const email = await waitFor(() => lastEmailTo(org.trainee.email));
    expect(email.template).toBe('courseAssigned');
    expect(email.subject).toBe('New course: Git Basics');
    expect(email.text).toContain('Vikram Shah assigned you a new course');
    expect(email.text).toContain('Note: Start with chapter 1.');
    expect(email.text).toContain('http://localhost:5173/path');
  });

  test('the rules of the form and the course', async () => {
    const manager = await loginAs(app, org.manager);
    const draft = await makeReadyCourse(trainer, { title: 'Docker Basics' });
    const problem = async (body, status, code, message, field) => {
      const { body: answer } = await assignTo(manager, org.trainee, body).expect(status);
      expect(answer.error).toEqual({ code, message, field });
    };
    await problem({ courseId: git.courseId, dueDate: dayText(-1) }, 422, 'VALIDATION_ERROR', 'Pick today or a later date.', 'dueDate');
    await problem({ courseId: git.courseId, dueDate: '2026-02-30' }, 422, 'VALIDATION_ERROR', 'Enter a valid date.', 'dueDate');
    await problem({ courseId: git.courseId, startDate: dayText(5), dueDate: dayText(2) }, 422, 'VALIDATION_ERROR', 'Pick a due date on or after the start date.', 'dueDate');
    await problem({ courseId: git.courseId, traineeIds: [id(org.trainee)] }, 422, 'VALIDATION_ERROR', 'Unknown field: traineeIds.', 'traineeIds');
    await problem({ courseId: 'nope' }, 404, 'COURSE_NOT_FOUND', 'This course does not exist.', 'courseId');
    await problem({ courseId: draft.courseId }, 409, 'COURSE_NOT_PUBLISHED', 'Only published courses can be assigned.', 'courseId');
    // Today is fine; the second time is refused.
    await assignTo(manager, org.trainee, { courseId: git.courseId, dueDate: dayText(0) }).expect(201);
    await problem({ courseId: git.courseId }, 409, 'ALREADY_ASSIGNED', 'Rahul Mehta already has this course.', 'courseId');
    await Enrollment.updateOne({ userId: org.trainee._id }, { $set: { completedAt: new Date() } });
    await problem({ courseId: git.courseId }, 409, 'COURSE_COMPLETED', 'Rahul Mehta already completed this course.', 'courseId');
  });

  test('who may assign: 403 for trainees and for staff who are not the trainee’s; 404 for other teams', async () => {
    const trainee = await loginAs(app, org.trainee);
    expect((await assignTo(trainee, org.trainee, { courseId: git.courseId }).expect(403)).body.error.message).toBe('Only an admin or a trainee’s manager or trainer can assign courses.');
    const manager = await loginAs(app, org.manager);
    // The manager sees their trainer, but a trainer is not a trainee.
    expect((await assignTo(manager, org.trainer, { courseId: git.courseId }).expect(403)).body.error.message).toBe('You can assign courses only to your own trainees.');
    // Another team's trainee: the same 404 as a person who does not exist.
    expect((await assignTo(manager, org.otherTrainee, { courseId: git.courseId }).expect(404)).body.error.code).toBe('USER_NOT_FOUND');
    expect((await assignTo(trainer, org.otherTrainee, { courseId: git.courseId }).expect(404)).body.error.code).toBe('USER_NOT_FOUND');
    // The trainee's own trainer and the admin may.
    await assignTo(trainer, org.trainee, { courseId: git.courseId }).expect(201);
    const admin = await loginAs(app, org.admin);
    const other = await makePublishedCourse(trainer, { title: 'Docker Basics' });
    expect((await assignTo(admin, org.otherTrainee, { courseId: other.courseId }).expect(201)).body.source).toBe('admin');
  });

  test('two clicks at the same moment: one assignment, one 409', async () => {
    const manager = await loginAs(app, org.manager);
    const results = await Promise.all([assignTo(manager, org.trainee, { courseId: git.courseId }), assignTo(trainer, org.trainee, { courseId: git.courseId })]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    expect(await Enrollment.countDocuments({ userId: org.trainee._id })).toBe(1);
    const path = await LearningPath.findOne({ traineeId: org.trainee._id }).lean();
    expect(path.entries).toHaveLength(1);
  });

  test('the "Add Course" search shows each published course with its state for the trainee', async () => {
    const docker = await makePublishedCourse(trainer, { title: 'Docker Basics' });
    await makeReadyCourse(trainer, { title: 'A draft course' });
    await assignTo(trainer, org.trainee, { courseId: git.courseId }).expect(201);
    const { body } = await trainer.get(`/api/users/${id(org.trainee)}/assignable-courses`).expect(200);
    expect(body.trainee).toEqual({ id: id(org.trainee), name: 'Rahul Mehta' });
    expect(body.items.map((item) => [item.title, item.availability, item.reason])).toEqual([
      ['Docker Basics', 'available', null],
      ['Git Basics', 'assigned', 'Already assigned'],
    ]);
    expect(body.items[0]).toMatchObject({ id: docker.courseId, levelLabel: 'Beginner', categoryLabel: 'Software engineering', trainer: { id: id(org.trainer), name: 'Asha Verma' } });
  });
});

describe('assign one course to several trainees', () => {
  test('each trainee is assigned or skipped with the reason; one email each', async () => {
    const secondTrainee = await makeUser({ role: 'employee', name: 'Neha Singh', managerId: org.manager._id, trainerId: org.trainer._id });
    const gone = await makeUser({ role: 'employee', name: 'Old Trainee', managerId: org.manager._id, status: 'deactivated' });
    const manager = await loginAs(app, org.manager);
    await assignTo(manager, secondTrainee, { courseId: git.courseId }).expect(201);
    outbox.length = 0;

    const { body } = await manager
      .post('/api/enrollments/bulk')
      .send({ courseId: git.courseId, traineeIds: [id(org.trainee), id(org.trainee), id(secondTrainee), id(gone), id(org.trainer), id(org.otherTrainee), 'not-an-id'], dueDate: dayText(7) })
      .expect(201);
    expect(body.course).toEqual({ id: git.courseId, title: 'Git Basics' });
    expect(body.assigned.map((item) => item.trainee)).toEqual([{ id: id(org.trainee), name: 'Rahul Mehta' }]);
    expect(body.assigned[0]).toMatchObject({ source: 'manager', dueDate: dueIso(dayText(7)), isDueSoon: true });
    expect(body.skipped).toEqual([
      { trainee: { id: id(secondTrainee), name: 'Neha Singh' }, code: 'ALREADY_ASSIGNED', reason: 'Already assigned' },
      { trainee: { id: id(gone), name: 'Old Trainee' }, code: 'USER_DEACTIVATED', reason: 'Account deactivated' },
      // The manager sees their trainer, but a trainer is not a trainee: the name shows, the reason is the same.
      { trainee: { id: id(org.trainer), name: 'Asha Verma' }, code: 'FORBIDDEN', reason: 'Not your trainee' },
      // Another team: the same words as an unknown id, so ids do not reveal names.
      { trainee: { id: id(org.otherTrainee), name: 'Unknown trainee' }, code: 'FORBIDDEN', reason: 'Not your trainee' },
      { trainee: { id: 'not-an-id', name: 'Unknown trainee' }, code: 'FORBIDDEN', reason: 'Not your trainee' },
    ]);
    await waitFor(() => lastEmailTo(org.trainee.email));
    expect(outbox.map((message) => message.to.email)).toEqual([org.trainee.email]);

    const problem = async (send, message, field) => {
      expect((await manager.post('/api/enrollments/bulk').send(send).expect(422)).body.error).toMatchObject({ message, field });
    };
    await problem({ courseId: git.courseId, traineeIds: [] }, 'Choose at least one trainee.', 'traineeIds');
    await problem({ courseId: git.courseId, traineeIds: Array.from({ length: 201 }, (_, n) => `id${n}`) }, 'Assign to 200 trainees or fewer at a time.', 'traineeIds');
    await problem({ traineeIds: [id(org.trainee)] }, 'Choose a course.', 'courseId');
  });

  test('the trainee picker lists active trainees the viewer may assign, with their departments', async () => {
    await makeUser({ role: 'employee', name: 'Old Trainee', managerId: org.manager._id, status: 'deactivated' });
    const manager = await loginAs(app, org.manager);
    const { body } = await manager.get('/api/assignable-trainees').expect(200);
    expect(body.items).toEqual([
      { id: id(org.trainee), name: 'Rahul Mehta', employeeId: org.trainee.employeeId, jobTitle: 'Tester', department: { id: id(org.department), name: 'Engineering' }, managerId: id(org.manager) },
    ]);
    expect(body.departments).toEqual([{ id: id(org.department), name: 'Engineering', count: 1 }]);
    const admin = await loginAs(app, org.admin);
    expect((await admin.get('/api/assignable-trainees').expect(200)).body.items.map((item) => item.name)).toEqual(['Rahul Mehta', 'Sara Khan']);
    const trainee = await loginAs(app, org.trainee);
    expect((await trainee.get('/api/assignable-trainees').expect(403)).body.error.message).toBe('Only staff assign courses.');
  });
});

describe('assignment lists', () => {
  test('who has a course: the course trainer sees everyone, another manager only their team', async () => {
    const admin = await loginAs(app, org.admin);
    await assignTo(trainer, org.trainee, { courseId: git.courseId, dueDate: dayText(3) }).expect(201);
    await assignTo(admin, org.otherTrainee, { courseId: git.courseId }).expect(201);
    await Enrollment.updateOne({ userId: org.otherTrainee._id }, { $set: { dueDate: new Date(Date.now() - 3 * 86_400_000) } });

    const { body } = await trainer.get(`/api/courses/${git.courseId}/assignments`).expect(200);
    expect(body.course).toEqual({ id: git.courseId, title: 'Git Basics', status: 'published' });
    expect(body.items.map((item) => [item.trainee.name, item.isOverdue])).toEqual([
      ['Rahul Mehta', false],
      ['Sara Khan', true],
    ]);
    expect(body.items[0].trainee).toEqual({ id: id(org.trainee), name: 'Rahul Mehta', employeeId: org.trainee.employeeId, department: { id: id(org.department), name: 'Engineering' }, isTrainee: true });
    expect(body.summary).toEqual({ total: 2, notStarted: 2, inProgress: 0, completed: 0, overdue: 1, awaitingReview: 0 });

    const otherManager = await loginAs(app, org.otherManager);
    expect((await otherManager.get(`/api/courses/${git.courseId}/assignments`).expect(200)).body.items.map((item) => item.trainee.name)).toEqual(['Sara Khan']);
    await trainer.get('/api/courses/000000000000000000000000/assignments').expect(404);
    const trainee = await loginAs(app, org.trainee);
    expect((await trainee.get(`/api/courses/${git.courseId}/assignments`).expect(403)).body.error.message).toBe('You cannot see course assignments.');
  });

  test('every assignment the viewer may see, with filters and search', async () => {
    const admin = await loginAs(app, org.admin);
    const docker = await makePublishedCourse(trainer, { title: 'Docker Basics' });
    const otherTrainer = await loginAs(app, org.otherTrainer);
    const sales = await makePublishedCourse(otherTrainer, { title: 'Sales Calls' });
    await assignTo(trainer, org.trainee, { courseId: git.courseId }).expect(201);
    await assignTo(trainer, org.trainee, { courseId: docker.courseId }).expect(201);
    await assignTo(admin, org.otherTrainee, { courseId: git.courseId }).expect(201);
    await assignTo(admin, org.otherTrainee, { courseId: sales.courseId }).expect(201);

    const titles = (body) => body.items.map((item) => `${item.trainee.name}: ${item.course.title}`).sort();
    // The trainer: their trainee, and everyone in their own courses (Sara in Git Basics), not Sara's sales course.
    const { body } = await trainer.get('/api/assignments').expect(200);
    expect(titles(body)).toEqual(['Rahul Mehta: Docker Basics', 'Rahul Mehta: Git Basics', 'Sara Khan: Git Basics']);
    expect(body.items.find((item) => item.trainee.name === 'Sara Khan')).toMatchObject({ source: 'admin', sourceLabel: 'Assigned', group: null, assignedBy: { name: 'Priya Nair', role: 'admin' } });
    expect(body.summary).toEqual({ total: 3, notStarted: 3, inProgress: 0, completed: 0, overdue: 0 });
    expect(body.filters.courses.map((course) => course.name)).toEqual(['Docker Basics', 'Git Basics']);

    expect(titles((await trainer.get(`/api/assignments?courseId=${docker.courseId}`).expect(200)).body)).toEqual(['Rahul Mehta: Docker Basics']);
    expect(titles((await trainer.get('/api/assignments?search=sara').expect(200)).body)).toEqual(['Sara Khan: Git Basics']);
    expect((await trainer.get('/api/assignments?status=overdue').expect(200)).body.items).toEqual([]);
    expect((await trainer.get('/api/assignments?status=late').expect(422)).body.error.field).toBe('status');
    const manager = await loginAs(app, org.manager);
    expect(titles((await manager.get('/api/assignments').expect(200)).body)).toEqual(['Rahul Mehta: Docker Basics', 'Rahul Mehta: Git Basics']);
    expect((await admin.get('/api/assignments').expect(200)).body.items).toHaveLength(4);
    const trainee = await loginAs(app, org.trainee);
    await trainee.get('/api/assignments').expect(403);
  });
});

describe('rules that now see real assignments', () => {
  test('a course somebody has stays published and cannot be deleted; the builder shows the numbers', async () => {
    await assignTo(trainer, org.trainee, { courseId: git.courseId }).expect(201);
    expect((await trainer.post(`${BASE}/${git.courseId}/status`).send({ status: 'draft' }).expect(409)).body.error.code).toBe('COURSE_IN_USE');
    const { body } = await trainer.get(`${BASE}/${git.courseId}`).expect(200);
    expect(body.assignments).toEqual({ total: 1, completed: 0, inProgress: 0, notStarted: 1 });
    expect(body.permissions).toMatchObject({ canUnpublish: false, canDelete: false });
    // Archiving is still possible.
    await trainer.post(`${BASE}/${git.courseId}/status`).send({ status: 'archived' }).expect(200);
  });

  test('a person with course assignments cannot be deleted (assigned to them, or by them)', async () => {
    const manager = await loginAs(app, org.manager);
    const fresh = await makeUser({ role: 'employee', name: 'New Person', managerId: org.manager._id });
    await assignTo(manager, fresh, { courseId: git.courseId }).expect(201);
    const admin = await loginAs(app, org.admin);
    const { body } = await admin.delete(`/api/admin/users/${id(fresh)}`).expect(409);
    expect(body.error.message).toContain('course assignments');
  });

  test('a trainee opens the PDF of a published course only after it is assigned', async () => {
    const pdf = await uploadFile(app, trainer);
    await trainer.post(`${BASE}/${git.courseId}/activities/${git.lessonId}/materials`).send({ kind: 'pdf', title: 'Cheat sheet', fileId: pdf.id }).expect(201);
    await trainer.post(`${BASE}/${git.courseId}/publish`).expect(200);
    const trainee = await loginAs(app, org.trainee);
    await trainee.get(`/api/files/${pdf.id}/url`).expect(404);
    await assignTo(trainer, org.trainee, { courseId: git.courseId }).expect(201);
    await trainee.get(`/api/files/${pdf.id}/url`).expect(200);
  });
});

describe('trainer emails', () => {
  test('a new trainer: the trainer and the trainee get an email; the same trainer again sends none', async () => {
    const newTrainer = await makeUser({ role: 'trainer', name: 'Meera Iyer', managerId: org.manager._id });
    const manager = await loginAs(app, org.manager);
    await manager.patch(`/api/users/${id(org.trainee)}/trainer`).send({ trainerId: id(newTrainer), instruction: 'Focus on Git first.' }).expect(200);

    const toTrainer = await waitFor(() => lastEmailTo(newTrainer.email));
    expect(toTrainer.template).toBe('traineeAssigned');
    expect(toTrainer.subject).toBe('New trainee: Rahul Mehta');
    expect(toTrainer.text).toContain('Vikram Shah made you the trainer of Rahul Mehta');
    expect(toTrainer.text).toContain('Note: Focus on Git first.');
    expect(toTrainer.text).toContain(`http://localhost:5173/workspace/trainees/${id(org.trainee)}`);
    const toTrainee = await waitFor(() => lastEmailTo(org.trainee.email));
    expect(toTrainee.template).toBe('trainerAssigned');
    expect(toTrainee.subject).toBe('Your trainer is now Meera Iyer');

    // A new note for the same trainer is not a new assignment.
    outbox.length = 0;
    await manager.patch(`/api/users/${id(org.trainee)}/trainer`).send({ trainerId: id(newTrainer), instruction: 'Also Docker.' }).expect(200);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(outbox).toEqual([]);
  });

  test('an admin edit that changes the trainer sends both emails; a deactivated trainee gets none', async () => {
    const admin = await loginAs(app, org.admin);
    const edit = (person, trainerId) =>
      admin.patch(`/api/admin/users/${id(person)}`).send({
        name: person.name,
        jobTitle: person.jobTitle,
        employeeId: person.employeeId,
        role: 'employee',
        departmentId: id(org.department),
        managerId: id(person.managerId),
        trainerId,
      });
    await edit(org.trainee, id(org.otherTrainer)).expect(200);
    expect((await waitFor(() => lastEmailTo(org.otherTrainer.email))).template).toBe('traineeAssigned');
    expect((await waitFor(() => lastEmailTo(org.trainee.email))).template).toBe('trainerAssigned');

    outbox.length = 0;
    await User.updateOne({ _id: org.otherTrainee._id }, { $set: { status: 'deactivated' } });
    const sleeping = await User.findById(org.otherTrainee._id);
    await edit(sleeping, id(org.trainer)).expect(200);
    await waitFor(() => lastEmailTo(org.trainer.email));
    expect(emailsTo(org.otherTrainee.email)).toEqual([]);
  });
});
