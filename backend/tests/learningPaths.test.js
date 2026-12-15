/**
 * Phase 6: learning paths (/api/users/:id/learning-path, /api/users/me/learning-path,
 * /api/learning-paths, /api/path-templates), the path lock on the course page, group
 * assignments (/api/groups/:id/assignments), the learner catalogue (/api/courses) and
 * the workspace pages (/api/workspace/catalogue, /api/workspace/trainees/:id).
 */

const { createApp } = require('../src/app');
const { Enrollment, LearningPath, Group } = require('../src/models');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, makeUser, loginAs, waitFor, outbox, lastEmailTo } = require('./helpers/factories');
const { BASE, makePublishedCourse, makeReadyCourse } = require('./helpers/courses');
const { dayText, dueIso } = require('./helpers/dates');

let app;
let org;
let trainer;
let git;
let docker;

beforeAll(startTestDb);
beforeEach(async () => {
  await clearTestDb();
  outbox.length = 0;
  app = createApp();
  org = await makeOrg();
  trainer = await loginAs(app, org.trainer);
  git = await makePublishedCourse(trainer, { title: 'Git Basics' });
  docker = await makePublishedCourse(trainer, { title: 'Docker Basics', categoryId: 'security' });
});
afterAll(stopTestDb);

const id = (doc) => String(doc._id);
const assign = (agent, trainee, courseId, extra = {}) => agent.post(`/api/users/${id(trainee)}/enrollments`).send({ courseId, ...extra }).expect(201);
const pathUrl = (trainee) => `/api/users/${id(trainee)}/learning-path`;
/** The form values of a path view (what the editor page sends back). */
const formOf = (view) => {
  const source = view.draft ?? { ...view.path, entries: view.entries };
  return {
    name: source.name,
    description: source.description,
    goals: source.goals,
    entries: source.entries.map((entry) => ({
      id: entry.id,
      courseId: entry.courseId,
      priority: entry.priority,
      startDate: entry.startDate,
      dueDate: entry.dueDate,
      instructions: entry.instructions,
      unlock: entry.unlock,
      prerequisiteCourseIds: entry.prerequisiteCourseIds,
    })),
  };
};

describe('the trainee’s path and the lock', () => {
  test('courses open in path order: the second is locked until the first is completed', async () => {
    await assign(trainer, org.trainee, git.courseId);
    await assign(trainer, org.trainee, docker.courseId);
    const trainee = await loginAs(app, org.trainee);

    const { body: path } = await trainee.get('/api/users/me/learning-path').expect(200);
    expect(path).toMatchObject({ name: "Rahul's learning path", goals: [], completedCount: 0, total: 2, current: { course: { id: git.courseId } } });
    expect(path.items.map((item) => [item.course.title, item.state, item.lockedBy.map((course) => course.title)])).toEqual([
      ['Git Basics', 'current', []],
      ['Docker Basics', 'locked', ['Git Basics']],
    ]);
    expect(path.items[1]).toMatchObject({ position: 2, source: { type: 'individual' }, groupName: null, course: { categoryLabel: 'Security and compliance', trainer: { name: 'Asha Verma' } } });

    // The course page of a locked course answers 403; the current one opens.
    const { body: locked } = await trainee.get(`/api/courses/${docker.courseId}`).expect(403);
    expect(locked.error).toEqual({ code: 'COURSE_LOCKED', message: 'Complete “Git Basics” first. This course opens after that.', field: null });
    await trainee.get(`/api/courses/${git.courseId}`).expect(200);

    // Completing the first course (Phase 7 writes this) opens the second.
    await Enrollment.updateOne({ userId: org.trainee._id, courseId: git.courseId }, { $set: { completedAt: new Date(), completedLessonCount: 3 } });
    const { body: after } = await trainee.get('/api/users/me/learning-path').expect(200);
    expect(after.items.map((item) => item.state)).toEqual(['completed', 'current']);
    await trainee.get(`/api/courses/${docker.courseId}`).expect(200);

    // Staff are not on a path.
    expect((await trainer.get('/api/users/me/learning-path').expect(200)).body).toMatchObject({ items: [], total: 0, current: null });
  });
});

describe('the path editor', () => {
  test('save a draft (order, unlock, dates), publish it: new course assigned, removed course dropped, dates updated', async () => {
    const sql = await makePublishedCourse(trainer, { title: 'SQL Basics', categoryId: 'ai-data' });
    await assign(trainer, org.trainee, git.courseId);
    await assign(trainer, org.trainee, docker.courseId);
    const { body: view } = await trainer.get(pathUrl(org.trainee)).expect(200);
    expect(view.trainee).toEqual({ id: id(org.trainee), name: 'Rahul Mehta', jobTitle: 'Tester', trainer: { id: id(org.trainer), name: 'Asha Verma' }, manager: { id: id(org.manager), name: 'Vikram Shah' } });
    expect(view.entries.map((entry) => [entry.course.title, entry.canRemove, entry.enrollment.status])).toEqual([
      ['Git Basics', true, 'not-started'],
      ['Docker Basics', true, 'not-started'],
    ]);
    expect(view).toMatchObject({ draft: null, permissions: { canEdit: true } });

    // The draft: SQL first (opens at once), Git second with new dates, Docker removed.
    const form = formOf(view);
    const due = dayText(20);
    const draft = {
      name: 'Rahul’s backend path',
      description: 'From Git to SQL.',
      goals: 'Ship an API\n\nWrite SQL',
      entries: [
        { courseId: sql.courseId, unlock: 'always', priority: 'high', startDate: '', dueDate: '', instructions: 'Start here.', prerequisiteCourseIds: [] },
        { ...form.entries[0], dueDate: due, unlock: 'custom', prerequisiteCourseIds: [sql.courseId, git.courseId, 'zzz'] },
      ],
    };
    const { body: saved } = await trainer.put(`${pathUrl(org.trainee)}/draft`).send(draft).expect(200);
    expect(saved.draft.entries.map((entry) => [entry.course.title, entry.unlock, entry.dueDate, entry.prerequisiteCourseIds])).toEqual([
      ['SQL Basics', 'always', '', []],
      // The entry's own course and unknown ids are dropped from its prerequisites.
      ['Git Basics', 'custom', due, [sql.courseId]],
    ]);
    expect(saved.draft.entries[1].id).toBe(view.entries[0].id); // the same entry keeps its id
    // Until publish, the trainee's path and enrollments do not change.
    expect(saved.state.items.map((item) => item.course.title)).toEqual(['Git Basics', 'Docker Basics']);
    expect(await Enrollment.countDocuments({ userId: org.trainee._id })).toBe(2);

    outbox.length = 0;
    const { body: published } = await trainer.post(`${pathUrl(org.trainee)}/publish`).expect(200);
    expect(published.draft).toBeNull();
    expect(published.path).toMatchObject({ name: 'Rahul’s backend path', goals: 'Ship an API\n\nWrite SQL', updatedBy: { id: id(org.trainer), name: 'Asha Verma' } });
    expect(published.state.goals).toEqual(['Ship an API', 'Write SQL']);
    expect(published.state.items.map((item) => [item.course.title, item.state])).toEqual([
      ['SQL Basics', 'current'],
      ['Git Basics', 'locked'],
    ]);
    const rows = await Enrollment.find({ userId: org.trainee._id }).lean();
    expect(rows.map((row) => String(row.courseId)).sort()).toEqual([git.courseId, sql.courseId].sort()); // Docker was never started: dropped
    expect(rows.find((row) => String(row.courseId) === git.courseId).dueDate.toISOString()).toBe(dueIso(due));
    // One email, with only the new course.
    const email = await waitFor(() => lastEmailTo(org.trainee.email));
    expect(email.subject).toBe('New course: SQL Basics');
    expect(email.text).toContain('Note: Start here.');

    // Nothing left to publish or discard.
    expect((await trainer.post(`${pathUrl(org.trainee)}/publish`).expect(409)).body.error.code).toBe('NO_CHANGES');
    expect((await trainer.delete(`${pathUrl(org.trainee)}/draft`).expect(409)).body.error.code).toBe('NO_CHANGES');
  });

  test('discard drops the draft; a course assigned meanwhile is added to the draft too', async () => {
    await assign(trainer, org.trainee, git.courseId);
    const { body: view } = await trainer.get(pathUrl(org.trainee)).expect(200);
    await trainer.put(`${pathUrl(org.trainee)}/draft`).send({ ...formOf(view), name: 'A new name' }).expect(200);
    await assign(trainer, org.trainee, docker.courseId);
    const { body: withDraft } = await trainer.get(pathUrl(org.trainee)).expect(200);
    expect(withDraft.draft.entries.map((entry) => entry.course.title)).toEqual(['Git Basics', 'Docker Basics']);
    const { body: discarded } = await trainer.delete(`${pathUrl(org.trainee)}/draft`).expect(200);
    expect(discarded.draft).toBeNull();
    expect(discarded.path.name).toBe("Rahul's learning path");
    expect(discarded.entries.map((entry) => entry.course.title)).toEqual(['Git Basics', 'Docker Basics']);
  });

  test('the draft rules', async () => {
    const hidden = await makeReadyCourse(trainer, { title: 'Draft Course' });
    await assign(trainer, org.trainee, git.courseId);
    const draftUrl = `${pathUrl(org.trainee)}/draft`;
    const entry = (courseId, extra = {}) => ({ courseId, ...extra });
    const problem = async (entries, status, code, message, field) => {
      const { body } = await trainer.put(draftUrl).send({ name: 'Path', entries }).expect(status);
      expect(body.error).toEqual({ code, message, field });
    };
    await problem([entry('000000000000000000000000')], 404, 'COURSE_NOT_FOUND', 'A course in the path does not exist.', 'entries.0.courseId');
    await problem([entry(git.courseId), entry(hidden.courseId)], 409, 'COURSE_NOT_PUBLISHED', '“Draft Course” is not published, so it cannot be added.', 'entries.1.courseId');
    await problem([entry(git.courseId), entry(git.courseId)], 409, 'DUPLICATE_COURSE', '“Git Basics” is in the path twice.', 'entries.1.courseId');
    await problem([entry(git.courseId, { unlock: 'custom' })], 422, 'VALIDATION_ERROR', 'Choose at least one course that must come first.', 'entries.0.prerequisiteCourseIds');
    await problem([entry(git.courseId, { startDate: '2027-01-10', dueDate: '2027-01-05' })], 422, 'VALIDATION_ERROR', 'The deadline must be on or after the start date.', 'entries.0.dueDate');
    await problem([entry(git.courseId, { course: { title: 'x' } })], 422, 'VALIDATION_ERROR', 'Unknown field: course.', 'entries.0.course');
    // A started course stays in the path.
    await Enrollment.updateOne({ userId: org.trainee._id }, { $set: { completedLessonCount: 1 } });
    await problem([], 409, 'ENTRY_IN_PROGRESS', 'Rahul Mehta has started “Git Basics”, so it stays in the path. Their progress is kept.', null);
    const { body: view } = await trainer.get(pathUrl(org.trainee)).expect(200);
    expect(view.entries[0]).toMatchObject({ canRemove: false, enrollment: { status: 'in-progress', progressPercent: 33 } });
  });

  test('two editors at the same moment: the second save answers 409 PATH_CHANGED', async () => {
    await assign(trainer, org.trainee, git.courseId);
    const { body: view } = await trainer.get(pathUrl(org.trainee)).expect(200);
    const findOne = LearningPath.findOne.bind(LearningPath);
    // Somebody else saves between our read and our save.
    jest.spyOn(LearningPath, 'findOne').mockImplementationOnce(async (...args) => {
      const doc = await findOne(...args);
      await LearningPath.updateOne({ _id: doc._id }, { $inc: { __v: 1 } });
      return doc;
    });
    const { body } = await trainer.put(`${pathUrl(org.trainee)}/draft`).send(formOf(view)).expect(409);
    expect(body.error.code).toBe('PATH_CHANGED');
    jest.restoreAllMocks();
  });

  test('who may edit: staff of the trainee; 403 for trainees and for visible people who are not trainees; 404 for other teams', async () => {
    const trainee = await loginAs(app, org.trainee);
    expect((await trainee.get(pathUrl(org.trainee)).expect(403)).body.error.message).toBe('Only staff manage learning paths.');
    const manager = await loginAs(app, org.manager);
    await manager.get(pathUrl(org.trainee)).expect(200);
    expect((await manager.get(pathUrl(org.trainer)).expect(403)).body.error.message).toBe('You can manage the learning path of your own trainees only.');
    expect((await trainer.get(pathUrl(org.otherTrainee)).expect(404)).body.error.code).toBe('USER_NOT_FOUND');
  });

  test('the list of paths and the templates', async () => {
    await assign(trainer, org.trainee, git.courseId);
    const manager = await loginAs(app, org.manager);
    const { body } = await manager.get('/api/learning-paths').expect(200);
    expect(body.items).toEqual([
      {
        trainee: { id: id(org.trainee), name: 'Rahul Mehta', jobTitle: 'Tester' },
        name: "Rahul's learning path",
        courseCount: 1,
        completedCount: 0,
        current: { id: git.courseId, title: 'Git Basics' },
        hasDraft: false,
        updatedAt: expect.any(String),
        publishedAt: expect.any(String),
      },
    ]);
    expect((await manager.get('/api/learning-paths?search=nobody').expect(200)).body.items).toEqual([]);
    const admin = await loginAs(app, org.admin);
    expect((await admin.get('/api/learning-paths').expect(200)).body.items.map((item) => item.trainee.name)).toEqual(['Rahul Mehta', 'Sara Khan']);

    // Templates: the 17 career tracks; a course whose title a track names shows up once published.
    const { body: before } = await trainer.get('/api/path-templates').expect(200);
    expect(before.items).toHaveLength(17);
    const fullStack = (items) => items.find((template) => template.id === 'trk_full_stack');
    expect(fullStack(before.items)).toMatchObject({ name: 'Full Stack Developer', courses: [], courseIds: [] });
    expect(fullStack(before.items).plannedTitles.length).toBeGreaterThan(5);
    const gitFlow = await makeReadyCourse(trainer, { title: 'git workflow and code review' });
    expect(fullStack((await trainer.get('/api/path-templates').expect(200)).body.items)).toMatchObject({ courseIds: [gitFlow.courseId], courses: [] });
    await trainer.post(`${BASE}/${gitFlow.courseId}/publish`).expect(200);
    expect(fullStack((await trainer.get('/api/path-templates').expect(200)).body.items).courses).toEqual([{ id: gitFlow.courseId, title: 'git workflow and code review' }]);
    const trainee = await loginAs(app, org.trainee);
    expect((await trainee.get('/api/path-templates').expect(403)).body.error.message).toBe('Only staff use path templates.');
  });
});

describe('group assignments', () => {
  test('each chosen member gets each course in order, marked "From group"; skips are explained; one email each', async () => {
    const neha = await makeUser({ role: 'employee', name: 'Neha Singh', managerId: org.manager._id, trainerId: org.trainer._id });
    const { body: group } = await trainer.post('/api/groups').send({ name: 'Batch A', memberIds: [id(org.trainee), id(neha)] }).expect(201);
    await assign(trainer, neha, git.courseId);
    outbox.length = 0;

    const due = dayText(14);
    const { body } = await trainer
      .post(`/api/groups/${group.id}/assignments`)
      .send({
        courses: [
          { courseId: git.courseId, startDate: '', dueDate: due, instructions: 'Week 1' },
          { courseId: docker.courseId, startDate: '', dueDate: '', instructions: '' },
        ],
        priority: 'high',
        traineeIds: [id(org.trainee), id(neha), id(org.otherTrainee)],
      })
      .expect(201);
    expect(body.assigned).toEqual([
      { trainee: { id: id(org.trainee), name: 'Rahul Mehta' }, course: { id: git.courseId, title: 'Git Basics' } },
      { trainee: { id: id(org.trainee), name: 'Rahul Mehta' }, course: { id: docker.courseId, title: 'Docker Basics' } },
      { trainee: { id: id(neha), name: 'Neha Singh' }, course: { id: docker.courseId, title: 'Docker Basics' } },
    ]);
    expect(body.skipped).toEqual([
      { trainee: { id: id(neha), name: 'Neha Singh' }, course: { id: git.courseId, title: 'Git Basics' }, reason: 'Already has this course (their own entry stays)' },
      { trainee: { id: id(org.otherTrainee), name: 'Unknown' }, course: null, reason: 'Not in this group' },
    ]);
    const row = await Enrollment.findOne({ userId: org.trainee._id, courseId: git.courseId }).lean();
    expect(row).toMatchObject({ source: 'group', priority: 'high', instructions: 'Week 1' });
    expect(row.dueDate.toISOString()).toBe(dueIso(due));
    // One email per member, listing their new courses.
    await waitFor(() => lastEmailTo(neha.email));
    const rahulEmails = outbox.filter((message) => message.to.email === org.trainee.email);
    expect(rahulEmails).toHaveLength(1);
    expect(rahulEmails[0].subject).toBe('2 new courses for you');

    // The group page and list count the group's courses.
    const { body: page } = await trainer.get(`/api/groups/${group.id}`).expect(200);
    expect(page.group.courseCount).toBe(2);
    expect(page.courses).toEqual([
      { id: docker.courseId, title: 'Docker Basics', assignedCount: 2, completedCount: 0 },
      { id: git.courseId, title: 'Git Basics', assignedCount: 1, completedCount: 0 },
    ]);
    expect(page.members.map((member) => [member.name, member.groupCourseCount])).toEqual([
      ['Rahul Mehta', 2],
      ['Neha Singh', 1],
    ]);
    expect((await trainer.get('/api/groups').expect(200)).body.items[0].courseCount).toBe(2);

    // The trainee's path shows where the courses came from; the workspace labels them.
    const trainee = await loginAs(app, org.trainee);
    const { body: path } = await trainee.get('/api/users/me/learning-path').expect(200);
    expect(path.items.map((item) => [item.course.title, item.groupName])).toEqual([
      ['Git Basics', 'Batch A'],
      ['Docker Basics', 'Batch A'],
    ]);
    const { body: info } = await trainer.get(`/api/workspace/trainees/${id(org.trainee)}`).expect(200);
    expect(info.courses.map((course) => [course.course.title, course.sourceLabel, course.pathState, course.position])).toEqual([
      ['Git Basics', 'Group: Batch A', 'current', 1],
      ['Docker Basics', 'Group: Batch A', 'locked', 2],
    ]);
    const { body: assignments } = await trainer.get(`/api/assignments?groupId=${group.id}`).expect(200);
    expect(assignments.items.map((item) => item.sourceLabel)).toEqual(['Group: Batch A', 'Group: Batch A', 'Group: Batch A']);
    expect(assignments.filters.groups).toEqual([{ id: group.id, name: 'Batch A' }]);
  });

  test('the group rules', async () => {
    const hidden = await makeReadyCourse(trainer, { title: 'Draft Course' });
    const { body: group } = await trainer.post('/api/groups').send({ name: 'Batch B', memberIds: [id(org.trainee)] }).expect(201);
    const url = `/api/groups/${group.id}/assignments`;
    const send = (courses) => trainer.post(url).send({ courses, traineeIds: [id(org.trainee)] });
    expect((await send([{ courseId: hidden.courseId }]).expect(409)).body.error).toEqual({ code: 'COURSE_NOT_PUBLISHED', message: '“Draft Course” is not published.', field: 'courses.0.courseId' });
    expect((await send([{ courseId: git.courseId }, { courseId: git.courseId }]).expect(422)).body.error.message).toBe('“Git Basics” is chosen twice.');
    expect((await send([{ courseId: 'nope' }]).expect(404)).body.error.code).toBe('COURSE_NOT_FOUND');
    expect((await send([]).expect(422)).body.error.message).toBe('Choose at least one course.');
    // Another trainer's group: 404. An archived group: 409.
    const other = await loginAs(app, org.otherTrainer);
    await other.post(url).send({ courses: [{ courseId: git.courseId }], traineeIds: [id(org.trainee)] }).expect(404);
    await Group.updateOne({ _id: group.id }, { $set: { status: 'archived' } });
    expect((await send([{ courseId: git.courseId }]).expect(409)).body.error.code).toBe('GROUP_ARCHIVED');
    expect(await Enrollment.countDocuments()).toBe(0);
  });
});

describe('catalogues and the workspace', () => {
  test('the learner catalogue: published courses plus their own, each with its place on the way', async () => {
    const hidden = await makeReadyCourse(trainer, { title: 'Draft Course' });
    await assign(trainer, org.trainee, docker.courseId, { dueDate: dayText(5) });
    await assign(trainer, org.trainee, git.courseId, { dueDate: dayText(9) });
    const trainee = await loginAs(app, org.trainee);
    const { body } = await trainee.get('/api/courses').expect(200);
    expect(body.items.map((item) => [item.title, item.pathStatus])).toEqual([
      ['Docker Basics', 'current'], // the earliest due date first
      ['Git Basics', 'upcoming'],
    ]);
    expect(body.summary).toEqual({ total: 2, enrolled: 2, completed: 0, inProgress: 0 });
    expect(body.items[1]).toMatchObject({
      chapterCount: 2,
      activityCounts: { lesson: 1, video: 0, quiz: 1, assignment: 1, practical: 0 },
      trainer: { id: id(org.trainer), name: 'Asha Verma', jobTitle: 'Tester', avatarUrl: null },
      objectives: ['Make a commit', 'Open a branch'],
      enrollment: { course: { id: git.courseId }, status: 'not-started' },
    });
    // A draft course is not listed and its page is 404; an archived course they have stays.
    await trainee.get(`/api/courses/${hidden.courseId}`).expect(404);
    await trainer.post(`${BASE}/${docker.courseId}/status`).send({ status: 'archived' }).expect(200);
    expect((await trainee.get('/api/courses').expect(200)).body.items.map((item) => item.title)).toEqual(['Docker Basics', 'Git Basics']);

    // The course page: outline in order, permissions.
    const { body: page } = await trainee.get(`/api/courses/${docker.courseId}`).expect(200);
    expect(page.chapters.map((chapter) => [chapter.title, chapter.isFinal, chapter.activities.map((activity) => activity.type)])).toEqual([
      ['Getting started', false, ['lesson']],
      ['Final assessment', true, ['quiz', 'assignment']],
    ]);
    expect(page).toMatchObject({ certificate: null, permissions: { canLearn: true, canOpenActivities: true, isCompleted: false } });
    // Somebody without the course browses only; an archived course they do not have is 404.
    const manager = await loginAs(app, org.manager);
    expect((await manager.get(`/api/courses/${git.courseId}`).expect(200)).body).toMatchObject({ enrollment: null, permissions: { canLearn: false } });
    await manager.get(`/api/courses/${docker.courseId}`).expect(404);
    expect((await manager.get('/api/courses').expect(200)).body.items.map((item) => [item.title, item.pathStatus])).toEqual([['Git Basics', 'locked']]);
  });

  test('the workspace catalogue counts the trainees in the viewer’s scope', async () => {
    await assign(trainer, org.trainee, git.courseId);
    const admin = await loginAs(app, org.admin);
    await assign(admin, org.otherTrainee, git.courseId);
    const { body } = await trainer.get('/api/workspace/catalogue').expect(200);
    expect(body.items.map((item) => [item.title, item.assignedCount, item.permissions])).toEqual([
      ['Docker Basics', 0, { canAssign: true, canEdit: true }],
      ['Git Basics', 1, { canAssign: true, canEdit: true }],
    ]);
    expect(body.categories).toEqual([
      { id: 'security', label: 'Security and compliance' },
      { id: 'software-engineering', label: 'Software engineering' },
    ]);
    expect((await admin.get('/api/workspace/catalogue?categoryId=software-engineering').expect(200)).body.items).toMatchObject([{ title: 'Git Basics', assignedCount: 2 }]);
    const other = await loginAs(app, org.otherTrainer);
    expect((await other.get('/api/workspace/catalogue?search=git%20basics').expect(200)).body.items).toMatchObject([{ assignedCount: 1, permissions: { canEdit: false } }]);
    const trainee = await loginAs(app, org.trainee);
    expect((await trainee.get('/api/workspace/catalogue').expect(403)).body.error.message).toBe('Only admins, managers and trainers use the workspace.');
  });

  test('the workspace trainee info: trainer note, groups, path, permissions; 404 for other teams', async () => {
    const manager = await loginAs(app, org.manager);
    await manager.patch(`/api/users/${id(org.trainee)}/trainer`).send({ trainerId: id(org.trainer), instruction: 'Pair on Git.' }).expect(200);
    await trainer.post('/api/groups').send({ name: 'Batch C', memberIds: [id(org.trainee)] }).expect(201);
    const { body } = await manager.get(`/api/workspace/trainees/${id(org.trainee)}`).expect(200);
    expect(body.person).toEqual({
      id: id(org.trainee),
      role: 'employee',
      status: 'active',
      trainerInstruction: 'Pair on Git.',
      trainerAssignedAt: expect.any(String),
      trainerAssignedBy: { id: id(org.manager), name: 'Vikram Shah' },
    });
    expect(body.groups).toEqual([{ id: expect.any(String), name: 'Batch C', status: 'active' }]);
    expect(body.path).toMatchObject({ items: [], total: 0 });
    expect(body.permissions).toEqual({ canAssignTrainer: true, canAssignCourse: true, canEditPath: true, canChangeResources: true });
    // A staff member's page has no path.
    expect((await manager.get(`/api/workspace/trainees/${id(org.trainer)}`).expect(200)).body).toMatchObject({ path: null, courses: [], permissions: { canAssignCourse: false } });
    await trainer.get(`/api/workspace/trainees/${id(org.otherTrainee)}`).expect(404);
  });
});
