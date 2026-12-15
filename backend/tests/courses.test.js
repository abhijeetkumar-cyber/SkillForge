/**
 * Phase 4: courses in the course builder (/api/manage/courses): who may use it,
 * create, edit (the draft), publish, discard, status, delete, duplicate, the list,
 * and two editors at the same moment.
 */

const mongoose = require('mongoose');
const { createApp } = require('../src/app');
const { Course, CourseDraft, Module, Activity, AuditLog } = require('../src/models');
const usage = require('../src/services/courseUsage.service');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, loginAs } = require('./helpers/factories');
const { BASE, courseBody, lessonBody, moduleNamed, allActivities, makeReadyCourse } = require('./helpers/courses');

let app;
let org;

beforeAll(startTestDb);
beforeEach(async () => {
  await clearTestDb();
  app = createApp();
  org = await makeOrg();
});
afterEach(() => jest.restoreAllMocks());
afterAll(stopTestDb);

const id = (doc) => String(doc._id);

describe('who may use the course builder', () => {
  test('401 without a login; 403 for managers and trainees', async () => {
    const request = require('supertest');
    await request(app).get(BASE).expect(401);
    for (const user of [org.manager, org.trainee]) {
      const agent = await loginAs(app, user);
      const { body } = await agent.get(BASE).expect(403);
      expect(body.error).toEqual({ code: 'FORBIDDEN', message: 'Only trainers and admins can manage courses.', field: null });
      await agent.post(BASE).send(courseBody()).expect(403);
    }
    expect(await Course.countDocuments()).toBe(0);
  });

  test("another trainer's course answers 404 (the same as a course that does not exist); an admin opens it", async () => {
    const owner = await loginAs(app, org.trainer);
    const { courseId, lessonId } = await makeReadyCourse(owner);

    const other = await loginAs(app, org.otherTrainer);
    const notFound = { code: 'COURSE_NOT_FOUND', message: 'This course does not exist, or it is not yours to edit.', field: null };
    expect((await other.get(`${BASE}/${courseId}`).expect(404)).body.error).toEqual(notFound);
    await other.patch(`${BASE}/${courseId}`).send(courseBody({ title: 'Taken over' })).expect(404);
    await other.post(`${BASE}/${courseId}/publish`).expect(404);
    await other.delete(`${BASE}/${courseId}`).expect(404);
    await other.patch(`${BASE}/${courseId}/activities/${lessonId}`).send(lessonBody({ title: 'Changed by someone else' })).expect(404);
    expect((await other.get(BASE).expect(200)).body.items).toEqual([]);
    // A made-up id and a broken id give the same answer.
    expect((await other.get(`${BASE}/${new mongoose.Types.ObjectId()}`).expect(404)).body.error).toEqual(notFound);
    expect((await other.get(`${BASE}/not-an-id`).expect(404)).body.error).toEqual(notFound);

    const admin = await loginAs(app, org.admin);
    const { body } = await admin.get(`${BASE}/${courseId}`).expect(200);
    expect(body.course.trainer).toEqual({ id: id(org.trainer), name: 'Asha Verma' });
    expect((await admin.get(BASE).expect(200)).body.items.map((course) => course.id)).toEqual([courseId]);
  });
});

describe('creating a course', () => {
  test('a trainer creates a draft course with its empty final assessment', async () => {
    const agent = await loginAs(app, org.trainer);
    const { body } = await agent.post(BASE).send(courseBody({ title: '  Git   Basics ' })).expect(201);

    expect(body.version).toBe('live');
    expect(body.course).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        title: 'Git Basics', // trimmed, inner spaces collapsed
        status: 'draft',
        categoryId: 'software-engineering',
        categoryLabel: 'Software engineering',
        level: 'beginner',
        levelLabel: 'Beginner',
        durationMinutes: 90, // sent as text
        objectives: ['Make a commit', 'Open a branch'], // one per line, empty lines dropped
        tags: ['git', 'version control'], // a repeat (case ignored) counts once
        certificateValidMonths: null,
        thumbnail: null,
        trainer: { id: id(org.trainer), name: 'Asha Verma' },
        publishedAt: null,
        moduleCount: 0,
        lessonCount: 0,
        assessmentCount: 0,
        materialCount: 0,
      }),
    );
    expect(body.modules).toEqual([
      { id: expect.any(String), title: 'Final assessment', description: 'Pass the final quiz, then hand in the final assignment.', isFinal: true, activities: [] },
    ]);
    expect(body.draft).toEqual({ exists: false, createdAt: null, updatedAt: null, updatedBy: null, changes: [] });
    expect(body.publishProblems).toEqual(['Add at least one module.', 'Add the final quiz in “Final assessment”.', 'Add the final assignment in “Final assessment”.']);
    expect(body.permissions).toEqual({
      canEdit: true,
      canPublish: false,
      hasChanges: false,
      canArchive: false,
      canRestore: false,
      canUnpublish: false,
      canDelete: true,
      canDuplicate: true,
      canAssign: false,
    });
    expect(body.assignments).toEqual({ total: 0, completed: 0, inProgress: 0, notStarted: 0 });

    // The database: the course, its live final module, no draft, an audit row.
    const course = await Course.findById(body.course.id).lean();
    expect(String(course.trainerId)).toBe(id(org.trainer));
    expect(await Module.countDocuments({ courseId: course._id, isFinal: true })).toBe(1);
    expect(await CourseDraft.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments({ action: 'course.create', 'target.id': course._id })).toBe(1);
  });

  test('the form rules: 422 with the field; unknown fields are dropped', async () => {
    const agent = await loginAs(app, org.trainer);
    const problem = async (body, field, message) => {
      const { body: answer } = await agent.post(BASE).send(body).expect(422);
      expect(answer.error).toEqual({ code: 'VALIDATION_ERROR', field, message });
    };
    await problem(courseBody({ title: 'Gi' }), 'title', 'Enter the course title (3 characters or more).');
    await problem(courseBody({ description: 'Too short.' }), 'description', 'Enter the description (20 characters or more).');
    await problem(courseBody({ categoryId: 'cooking' }), 'categoryId', 'Choose a category.');
    await problem(courseBody({ durationMinutes: 'ninety' }), 'durationMinutes', 'Enter the duration in whole minutes.');
    await problem(courseBody({ durationMinutes: '2' }), 'durationMinutes', 'A course takes at least 5 minutes.');
    await problem(courseBody({ tags: 'a,b,c,d,e,f,g,h,i,j,k' }), 'tags', 'Use 10 tags or fewer.');
    await problem(courseBody({ certificateValidMonths: '61' }), 'certificateValidMonths', 'Use 60 months or fewer.');

    // Fields the form does not have never reach the database.
    const { body } = await agent
      .post(BASE)
      .send({ ...courseBody(), status: 'published', trainerId: id(org.otherTrainer), publishedAt: '2020-01-01T00:00:00.000Z' })
      .expect(201);
    expect(body.course.status).toBe('draft');
    expect(body.course.publishedAt).toBeNull();
    expect(body.course.trainer.id).toBe(id(org.trainer));
  });

  test('two courses cannot have the same title, case ignored, drafts included (409 COURSE_EXISTS)', async () => {
    const agent = await loginAs(app, org.trainer);
    const { body: first } = await agent.post(BASE).send(courseBody()).expect(201);
    const { body } = await (await loginAs(app, org.otherTrainer)).post(BASE).send(courseBody({ title: 'GIT BASICS' })).expect(409);
    expect(body.error).toEqual({ code: 'COURSE_EXISTS', field: 'title', message: 'A course called “Git Basics” already exists. Open it, or use another title.' });

    // A title that is only in a draft is taken too.
    await agent.patch(`${BASE}/${first.course.id}`).send(courseBody({ title: 'Docker Intro' })).expect(200);
    await agent.post(BASE).send(courseBody({ title: 'docker intro' })).expect(409);
    // A course may keep its own title.
    await agent.patch(`${BASE}/${first.course.id}`).send(courseBody({ title: 'Docker Intro', durationMinutes: '60' })).expect(200);
  });
});

describe('drafts and publishing', () => {
  test('publish checks the course, then copies the draft to the live rows with the same ids', async () => {
    const agent = await loginAs(app, org.trainer);
    const { body: created } = await agent.post(BASE).send(courseBody()).expect(201);
    const notReady = await agent.post(`${BASE}/${created.course.id}/publish`).expect(422);
    expect(notReady.body.error).toEqual({ code: 'COURSE_NOT_READY', field: null, message: 'Not ready to publish: Add at least one module.' });

    const ready = await makeReadyCourse(agent, { title: 'Docker Intro' });
    expect(ready.builder.publishProblems).toEqual([]);
    expect(ready.builder.permissions.canPublish).toBe(true);
    // Nothing is live yet: the content is only in the draft.
    expect(await Activity.countDocuments({ courseId: ready.courseId })).toBe(0);

    const { body } = await agent.post(`${BASE}/${ready.courseId}/publish`).expect(200);
    expect(body.version).toBe('live');
    expect(body.course.status).toBe('published');
    expect(body.course.publishedAt).toEqual(expect.any(String));
    expect(body.course.lastPublishedAt).toBe(body.course.publishedAt);
    expect(body.draft.exists).toBe(false);
    expect(allActivities(body).map((activity) => [activity.title, activity.order, activity.isLive])).toEqual([
      ['What Git does', 1, true],
      ['Final quiz', 2, true],
      ['Final assignment', 3, true],
    ]);

    // The live rows keep the draft's ids (trainees' progress stays attached).
    expect(await CourseDraft.countDocuments({ courseId: ready.courseId })).toBe(0);
    const live = await Activity.find({ courseId: ready.courseId }).sort({ order: 1 }).lean();
    expect(live.map((row) => String(row._id))).toEqual([ready.lessonId, ready.quizId, ready.assignmentId]);
    expect(live[0].content).toEqual(['Git keeps the history of your files.', 'Each commit is a snapshot of the whole project.']);
    expect((await Course.findById(ready.courseId)).lessonCount).toBe(3);
    expect(await Module.countDocuments({ courseId: ready.courseId })).toBe(2);

    // The answers are saved, but a normal query never returns them.
    expect(live[1].questions.every((question) => !('answerIndex' in question))).toBe(true);
    const withAnswers = await Activity.findById(ready.quizId).select('+questions.answerIndex').lean();
    expect(withAnswers.questions.map((question) => question.answerIndex)).toEqual([0, 0, null]);

    // Nothing left to publish.
    expect((await agent.post(`${BASE}/${ready.courseId}/publish`).expect(409)).body.error.code).toBe('NO_CHANGES');
    expect(await AuditLog.countDocuments({ action: 'course.publish' })).toBe(1);
  });

  test('a change to a published course goes to the draft; trainees keep the live version until publish or discard', async () => {
    const agent = await loginAs(app, org.trainer);
    const { courseId, lessonId } = await makeReadyCourse(agent);
    await agent.post(`${BASE}/${courseId}/publish`).expect(200);

    const { body: edited } = await agent.patch(`${BASE}/${courseId}/activities/${lessonId}`).send(lessonBody({ title: 'What Git really does' })).expect(200);
    await agent.patch(`${BASE}/${courseId}`).send(courseBody({ title: 'Git Basics for Teams' })).expect(200);
    expect(edited.version).toBe('draft');

    const { body: draft } = await agent.get(`${BASE}/${courseId}`).expect(200);
    expect(draft.course.title).toBe('Git Basics for Teams');
    expect(draft.draft).toEqual(
      expect.objectContaining({ exists: true, updatedBy: { id: id(org.trainer), name: 'Asha Verma' }, changes: ['Course details: title', 'Edited: What Git really does'] }),
    );
    expect(draft.permissions).toEqual(expect.objectContaining({ hasChanges: true, canPublish: true }));

    const { body: live } = await agent.get(`${BASE}/${courseId}?version=live`).expect(200);
    expect(live.version).toBe('live');
    expect(live.course.title).toBe('Git Basics');
    expect((await Activity.findById(lessonId)).title).toBe('What Git does');

    // Discard: back to the live version.
    const { body: discarded } = await agent.delete(`${BASE}/${courseId}/draft`).expect(200);
    expect(discarded.course.title).toBe('Git Basics');
    expect(discarded.draft.exists).toBe(false);
    expect((await agent.delete(`${BASE}/${courseId}/draft`).expect(409)).body.error.code).toBe('NO_CHANGES');

    // Publish again: the same activity row, a new title.
    await agent.patch(`${BASE}/${courseId}/activities/${lessonId}`).send(lessonBody({ title: 'What Git really does' })).expect(200);
    const { body: republished } = await agent.post(`${BASE}/${courseId}/publish`).expect(200);
    expect(republished.course.status).toBe('published');
    expect((await Activity.findById(lessonId)).title).toBe('What Git really does');
    expect(await Activity.countDocuments({ courseId })).toBe(3);
  });

  test('publish refuses work the live models refuse, and changes nothing', async () => {
    const agent = await loginAs(app, org.trainer);
    const { courseId } = await makeReadyCourse(agent);
    // A draft activity with a broken field (only possible by changing the draft directly).
    const draft = await CourseDraft.findOne({ courseId });
    draft.activities[0].minutes = 9999;
    draft.markModified('activities');
    await draft.save();

    const { body } = await agent.post(`${BASE}/${courseId}/publish`).expect(422);
    expect(body.error.code).toBe('COURSE_NOT_READY');
    expect(body.error.message).toMatch(/^Not ready to publish: /);
    // The transaction rolled back: still a draft course with no live activities, and the draft is kept.
    expect((await Course.findById(courseId)).status).toBe('draft');
    expect(await Activity.countDocuments({ courseId })).toBe(0);
    expect(await Module.countDocuments({ courseId })).toBe(1);
    expect(await CourseDraft.countDocuments({ courseId })).toBe(1);
  });
});

describe('status, delete and duplicate', () => {
  test('archive, restore and back to draft follow the rules', async () => {
    const agent = await loginAs(app, org.trainer);
    const { courseId } = await makeReadyCourse(agent);
    const status = (value) => agent.post(`${BASE}/${courseId}/status`).send({ status: value });

    expect((await status('archived').expect(409)).body.error.code).toBe('INVALID_STATUS_CHANGE'); // a draft is published with Publish
    expect((await status('published').expect(409)).body.error.code).toBe('INVALID_STATUS_CHANGE');
    expect((await status('hidden').expect(422)).body.error).toEqual(expect.objectContaining({ field: 'status', message: 'Choose draft, published or archived.' }));
    await agent.post(`${BASE}/${courseId}/publish`).expect(200);

    const { body: archived } = await status('archived').expect(200);
    expect(archived.course.status).toBe('archived');
    expect(archived.course.archivedAt).toEqual(expect.any(String));
    expect(archived.permissions).toEqual(expect.objectContaining({ canRestore: true, canArchive: false, canAssign: false }));
    const { body: restored } = await status('published').expect(200);
    expect(restored.course.archivedAt).toBeNull();

    // Back to draft only while nobody has the course (Phase 6 fills in the numbers).
    jest.spyOn(usage, 'assignmentNumbersByCourse').mockImplementation(async (ids) => new Map(ids.map((courseIdValue) => [String(courseIdValue), { total: 2, completed: 0, inProgress: 1, notStarted: 1 }])));
    expect((await status('draft').expect(409)).body.error.code).toBe('COURSE_IN_USE');
    jest.restoreAllMocks();
    expect((await status('draft').expect(200)).body.course.status).toBe('draft');
  });

  test('only a draft course is deleted, with everything in it', async () => {
    const agent = await loginAs(app, org.trainer);
    const { courseId } = await makeReadyCourse(agent);
    const published = await makeReadyCourse(agent, { title: 'Docker Intro' });
    await agent.post(`${BASE}/${published.courseId}/publish`).expect(200);

    expect((await agent.delete(`${BASE}/${published.courseId}`).expect(409)).body.error).toEqual({
      code: 'COURSE_IN_USE',
      field: null,
      message: 'Only a draft that nobody has can be deleted. Archive this course instead.',
    });
    expect((await agent.delete(`${BASE}/${courseId}`).expect(200)).body).toEqual({ id: courseId });
    expect(await Course.exists({ _id: courseId })).toBeNull();
    expect(await Module.countDocuments({ courseId })).toBe(0);
    expect(await CourseDraft.countDocuments({ courseId })).toBe(0);
    await agent.get(`${BASE}/${courseId}`).expect(404);
  });

  test('duplicate copies the latest version with new ids; the copy is a draft', async () => {
    const trainer = await loginAs(app, org.trainer);
    const source = await makeReadyCourse(trainer);
    await trainer.post(`${BASE}/${source.courseId}/publish`).expect(200);
    // An unpublished change is copied too.
    await trainer.patch(`${BASE}/${source.courseId}/activities/${source.lessonId}`).send(lessonBody({ title: 'Changed lesson' })).expect(200);

    const { body: copy } = await trainer.post(`${BASE}/${source.courseId}/duplicate`).expect(201);
    expect(copy.course).toEqual(expect.objectContaining({ title: 'Copy of Git Basics', status: 'draft', publishedAt: null, trainer: { id: id(org.trainer), name: 'Asha Verma' } }));
    expect(copy.version).toBe('draft');
    expect(allActivities(copy).map((activity) => activity.title)).toEqual(['Changed lesson', 'Final quiz', 'Final assignment']);
    const sourceIds = [source.lessonId, source.quizId, source.assignmentId, source.moduleId, source.finalId];
    for (const thing of [...copy.modules, ...allActivities(copy)]) expect(sourceIds).not.toContain(thing.id);
    expect(copy.publishProblems).toEqual([]);
    // The copy's answers came along (the trainer edits them in the copy).
    expect(allActivities(copy)[1].questions.map((question) => question.answerIndex)).toEqual([0, 0, null]);

    // A second copy gets the next free title. An admin's copy stays with the course's trainer.
    const { body: second } = await (await loginAs(app, org.admin)).post(`${BASE}/${source.courseId}/duplicate`).expect(201);
    expect(second.course.title).toBe('Copy of Git Basics (2)');
    expect(second.course.trainer.id).toBe(id(org.trainer));
    expect(await AuditLog.countDocuments({ action: 'course.duplicate' })).toBe(2);
  });
});

describe('the course list', () => {
  test('summary, filters, search and sort', async () => {
    const agent = await loginAs(app, org.trainer);
    const git = await makeReadyCourse(agent);
    await agent.post(`${BASE}/${git.courseId}/publish`).expect(200);
    await agent.patch(`${BASE}/${git.courseId}`).send(courseBody({ title: 'Git Basics', durationMinutes: '120' })).expect(200); // unpublished change
    await agent.post(BASE).send(courseBody({ title: 'Leading a Team', categoryId: 'leadership', tags: 'people' })).expect(201);
    // Another trainer's course is not in the list.
    await (await loginAs(app, org.otherTrainer)).post(BASE).send(courseBody({ title: 'Python Basics' })).expect(201);

    const { body } = await agent.get(BASE).expect(200);
    expect(body.summary).toEqual({ total: 2, draft: 1, published: 1, archived: 0, withChanges: 1 });
    expect(body.categories).toEqual([
      { id: 'leadership', label: 'Leadership and management' },
      { id: 'software-engineering', label: 'Software engineering' },
    ]);
    const gitRow = body.items.find((course) => course.id === git.courseId);
    expect(gitRow).toEqual(
      expect.objectContaining({
        title: 'Git Basics',
        status: 'published',
        moduleCount: 1,
        lessonCount: 1,
        assessmentCount: 2,
        assignedCount: 0,
        completedCount: 0,
        hasUnpublishedChanges: true,
        trainer: { id: id(org.trainer), name: 'Asha Verma' },
      }),
    );

    const titles = async (query) => (await agent.get(`${BASE}${query}`).expect(200)).body.items.map((course) => course.title);
    expect(await titles('?sort=title')).toEqual(['Git Basics', 'Leading a Team']);
    expect(await titles('?status=draft')).toEqual(['Leading a Team']);
    expect(await titles('?categoryId=software-engineering')).toEqual(['Git Basics']);
    expect(await titles('?search=version%20control')).toEqual(['Git Basics']); // a tag
    expect(await titles('?search=(')).toEqual([]); // typed characters are plain text
    expect(await titles('?assigned=with')).toEqual([]);
    expect(await titles('?sort=whatever')).toHaveLength(2); // an unknown sort falls back
    expect((await agent.get(`${BASE}?status=hidden`).expect(422)).body.error.field).toBe('status');
  });
});

describe('two editors at the same moment', () => {
  test('a save that lost the race answers 409 DRAFT_CHANGED and keeps the other change', async () => {
    const agent = await loginAs(app, org.trainer);
    const { courseId } = await makeReadyCourse(agent);

    // Between this request's read and its save, someone else saves the draft.
    const realFindOne = CourseDraft.findOne.bind(CourseDraft);
    jest.spyOn(CourseDraft, 'findOne').mockImplementationOnce(async (...args) => {
      const mine = await realFindOne(...args);
      const theirs = await realFindOne(...args);
      theirs.course = { ...theirs.course, durationMinutes: 45 };
      theirs.markModified('course');
      await theirs.save();
      return mine;
    });
    const { body } = await agent.post(`${BASE}/${courseId}/modules`).send({ title: 'Lost module' }).expect(409);
    expect(body.error).toEqual({ code: 'DRAFT_CHANGED', field: null, message: 'Someone else changed this course at the same moment. Reload the page and try again.' });

    const { body: now } = await agent.get(`${BASE}/${courseId}`).expect(200);
    expect(now.course.durationMinutes).toBe(45);
    expect(moduleNamed(now, 'Lost module')).toBeUndefined();
  });

  test('two first changes at the same moment: one draft, the second answers 409', async () => {
    const agent = await loginAs(app, org.trainer);
    const { body: created } = await agent.post(BASE).send(courseBody()).expect(201);
    const courseId = created.course.id;

    jest.spyOn(CourseDraft, 'findOne').mockImplementationOnce(async () => {
      // This request saw no draft; meanwhile another request makes one.
      await CourseDraft.create({ courseId, course: { title: 'Git Basics' }, modules: [] });
      return null;
    });
    expect((await agent.post(`${BASE}/${courseId}/modules`).send({ title: 'Second module' }).expect(409)).body.error.code).toBe('DRAFT_CHANGED');
    expect(await CourseDraft.countDocuments({ courseId })).toBe(1);
  });
});
