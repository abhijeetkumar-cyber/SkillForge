/**
 * Phase 4: what is inside a course (/api/manage/courses/:courseId/...): modules,
 * lessons and assessments, the final assessment rules, quiz answers, materials,
 * and the rules that keep trainees' history.
 */

const { createApp } = require('../src/app');
const { Activity, CourseDraft } = require('../src/models');
const usage = require('../src/services/courseUsage.service');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, loginAs } = require('./helpers/factories');
const { BASE, courseBody, lessonBody, quizBody, assignmentBody, moduleNamed, finalModule, allActivities, makeReadyCourse } = require('./helpers/courses');

let app;
let org;
let agent;

beforeAll(startTestDb);
beforeEach(async () => {
  await clearTestDb();
  app = createApp();
  org = await makeOrg();
  agent = await loginAs(app, org.trainer);
});
afterEach(() => jest.restoreAllMocks());
afterAll(stopTestDb);

const titlesOf = (builder) => builder.modules.map((module) => module.title);
const activityOf = (builder, activityId) => allActivities(builder).find((activity) => activity.id === activityId);
/** Pretends trainees completed these live activities (Phase 7 fills in the real numbers). */
const pretendCompleted = (...ids) => jest.spyOn(usage, 'completionCounts').mockResolvedValue(new Map(ids.map((activityId) => [activityId, 3])));

describe('modules', () => {
  test('add, rename, move and duplicate; the final assessment always stays last', async () => {
    const { courseId, moduleId, lessonId } = await makeReadyCourse(agent);
    const modules = `${BASE}/${courseId}/modules`;
    const { body: added } = await agent.post(modules).send({ title: 'Branches', description: 'Work in parallel.' }).expect(201);
    const branchesId = moduleNamed(added, 'Branches').id;
    expect(titlesOf(added)).toEqual(['Getting started', 'Branches', 'Final assessment']);

    // Down at the end: the final module does not move. Up: the order changes.
    expect(titlesOf((await agent.post(`${modules}/${branchesId}/move`).send({ direction: 'down' }).expect(200)).body)).toEqual(['Getting started', 'Branches', 'Final assessment']);
    expect(titlesOf((await agent.post(`${modules}/${branchesId}/move`).send({ direction: 'up' }).expect(200)).body)).toEqual(['Branches', 'Getting started', 'Final assessment']);
    expect((await agent.post(`${modules}/${branchesId}/move`).send({ direction: 'sideways' }).expect(422)).body.error.message).toBe('Choose up or down.');

    const { body: renamed } = await agent.patch(`${modules}/${moduleId}`).send({ title: 'First steps', description: 'Start here.' }).expect(200);
    expect(moduleNamed(renamed, 'First steps').description).toBe('Start here.');

    // Duplicate: a copy right after it, its items copied with new ids.
    const { body: copied } = await agent.post(`${modules}/${moduleId}/duplicate`).expect(201);
    expect(titlesOf(copied)).toEqual(['Branches', 'First steps', 'Copy of First steps', 'Final assessment']);
    const copiedLesson = moduleNamed(copied, 'Copy of First steps').activities[0];
    expect(copiedLesson.title).toBe('What Git does');
    expect(copiedLesson.id).not.toBe(lessonId);
    expect(copiedLesson.isLive).toBe(false);
    // Numbered 1..n in module order, the final quiz before the final assignment.
    expect(allActivities(copied).map((activity) => [activity.title, activity.order])).toEqual([
      ['What Git does', 1],
      ['What Git does', 2],
      ['Final quiz', 3],
      ['Final assignment', 4],
    ]);
    expect(copied.course.moduleCount).toBe(3);

    // Delete a module with its items.
    const { body: afterDelete } = await agent.delete(`${modules}/${moduleNamed(copied, 'Copy of First steps').id}`).expect(200);
    expect(allActivities(afterDelete)).toHaveLength(3);
    expect((await agent.delete(`${modules}/${branchesId}000`).expect(404)).body.error.code).toBe('MODULE_NOT_FOUND');
  });

  test('the final assessment cannot be renamed, moved, duplicated or deleted', async () => {
    const { courseId, finalId } = await makeReadyCourse(agent);
    const modules = `${BASE}/${courseId}/modules`;
    const { body: renamed } = await agent.patch(`${modules}/${finalId}`).send({ title: 'The last test', description: 'Two parts.' }).expect(200);
    expect(finalModule(renamed)).toEqual(expect.objectContaining({ title: 'Final assessment', description: 'Two parts.' }));

    const rule = async (call) => expect((await call.expect(422)).body.error.code).toBe('FINAL_ASSESSMENT_RULE');
    await rule(agent.delete(`${modules}/${finalId}`));
    await rule(agent.post(`${modules}/${finalId}/move`).send({ direction: 'up' }));
    await rule(agent.post(`${modules}/${finalId}/duplicate`));
  });

  test('a module with work trainees completed cannot be deleted (409 MODULE_IN_USE)', async () => {
    const { courseId, moduleId, lessonId } = await makeReadyCourse(agent);
    await agent.post(`${BASE}/${courseId}/publish`).expect(200);
    pretendCompleted(lessonId);
    const { body } = await agent.delete(`${BASE}/${courseId}/modules/${moduleId}`).expect(409);
    expect(body.error.code).toBe('MODULE_IN_USE');
    expect(await CourseDraft.countDocuments({ courseId })).toBe(0); // a refused change saves nothing
  });
});

describe('lessons and assessments', () => {
  test('a lesson: the text becomes paragraphs; numbers may arrive as text; unknown fields are dropped', async () => {
    const { body: created } = await agent.post(BASE).send(courseBody()).expect(201);
    const courseId = created.course.id;
    const { body: withModule } = await agent.post(`${BASE}/${courseId}/modules`).send({ title: 'Getting started' }).expect(201);
    const moduleId = moduleNamed(withModule, 'Getting started').id;

    const { body } = await agent
      .post(`${BASE}/${courseId}/modules/${moduleId}/activities`)
      .send({ ...lessonBody(), isLive: true, usage: { completedCount: 99 }, courseId: 'x', order: 7 })
      .expect(201);
    const lesson = activityOf(body, body.createdId);
    expect(lesson).toEqual(
      expect.objectContaining({
        type: 'lesson',
        title: 'What Git does',
        minutes: 10,
        order: 1,
        content: ['Git keeps the history of your files.', 'Each commit is a snapshot of the whole project.'],
        isLive: false,
        usage: { completedCount: 0, submissionCount: 0 },
      }),
    );
    const saved = (await CourseDraft.findOne({ courseId }).lean()).activities[0];
    expect(Object.keys(saved)).not.toEqual(expect.arrayContaining(['isLive', 'usage', 'courseId']));

    const problem = async (values, field, message) => {
      const { body: answer } = await agent.post(`${BASE}/${courseId}/modules/${moduleId}/activities`).send(values).expect(422);
      expect(answer.error).toEqual({ code: 'VALIDATION_ERROR', field, message });
    };
    await problem(lessonBody({ minutes: 'ten' }), 'minutes', 'Enter the time in whole minutes.');
    await problem(lessonBody({ content: 'Too short.' }), 'content', 'Enter the lesson text (40 characters or more).');
    await problem({ ...lessonBody(), type: 'game' }, 'type', 'Choose a lesson or assessment type.');
    await problem(quizBody({ questions: [] }), 'questions', 'Add at least one question.');
    await problem(quizBody({ questions: [{ kind: 'multiple-choice', text: 'Pick one answer.', options: ['Only one'], answerIndex: 0 }] }), 'questions.0.options', 'Add at least 2 answer options.');
    await problem(quizBody({ questions: [{ kind: 'true-false', text: 'Git is fast.', answerIndex: 2 }] }), 'questions.0.answerIndex', 'Choose True or False as the right answer.');
    await problem(assignmentBody({ formats: [] }), 'formats', 'Choose at least one way to hand in the work.');
  });

  test('quiz questions: the builder shows the answers; options are cleaned', async () => {
    const { courseId, quizId, builder } = await makeReadyCourse(agent);
    expect(activityOf(builder, quizId).questions).toEqual([
      { id: 'q1', kind: 'multiple-choice', text: 'Which command saves a snapshot?', options: ['git commit', 'git push'], answerIndex: 0, guidance: '' },
      { id: 'q2', kind: 'true-false', text: 'Git is a distributed system.', options: ['True', 'False'], answerIndex: 0, guidance: '' },
      { id: 'q3', kind: 'short-answer', text: 'Explain what a branch is.', options: [], answerIndex: null, guidance: 'Mentions a pointer to a commit.' },
    ]);
    // After publish the builder still shows them (read from the live rows by name).
    const { body } = await agent.post(`${BASE}/${courseId}/publish`).expect(200);
    expect(activityOf(body, quizId).questions.map((question) => question.answerIndex)).toEqual([0, 0, null]);
  });

  test('the final assessment holds one final quiz and one final assignment, quiz first', async () => {
    const { body: created } = await agent.post(BASE).send(courseBody()).expect(201);
    const courseId = created.course.id;
    const finalId = finalModule(created).id;
    const add = (values) => agent.post(`${BASE}/${courseId}/modules/${finalId}/activities`).send(values);

    expect((await add(lessonBody()).expect(422)).body.error).toEqual({
      code: 'FINAL_ASSESSMENT_RULE',
      field: 'type',
      message: 'The final assessment holds only a final quiz and a final assignment.',
    });
    await add(assignmentBody()).expect(201);
    const { body } = await add(quizBody()).expect(201);
    expect(finalModule(body).activities.map((activity) => activity.type)).toEqual(['quiz', 'assignment']);
    expect((await add(quizBody()).expect(409)).body.error).toEqual({ code: 'FINAL_SLOT_TAKEN', field: null, message: 'This course already has a final quiz. Edit it instead.' });
    expect((await add(assignmentBody()).expect(409)).body.error.code).toBe('FINAL_SLOT_TAKEN');
  });

  test('edit keeps the type; moves stay out of the final assessment', async () => {
    const { courseId, moduleId, lessonId, quizId } = await makeReadyCourse(agent);
    const activities = `${BASE}/${courseId}/activities`;
    expect((await agent.patch(`${activities}/${lessonId}`).send(quizBody()).expect(422)).body.error).toEqual({
      code: 'VALIDATION_ERROR',
      field: 'type',
      message: 'The type cannot change. Add a new item instead.',
    });

    const { body: withSecond } = await agent.post(`${BASE}/${courseId}/modules`).send({ title: 'Branches' }).expect(201);
    const branchesId = moduleNamed(withSecond, 'Branches').id;
    // Down at the end of a module: into the next one (never into the final module).
    const { body: moved } = await agent.post(`${activities}/${lessonId}/move`).send({ direction: 'down' }).expect(200);
    expect(moduleNamed(moved, 'Branches').activities.map((activity) => activity.id)).toEqual([lessonId]);
    const { body: notFurther } = await agent.post(`${activities}/${lessonId}/move`).send({ direction: 'down' }).expect(200);
    expect(moduleNamed(notFurther, 'Branches').activities.map((activity) => activity.id)).toEqual([lessonId]);
    // To a chosen module.
    const { body: back } = await agent.post(`${activities}/${lessonId}/module`).send({ moduleId }).expect(200);
    expect(moduleNamed(back, 'Getting started').activities.map((activity) => activity.id)).toEqual([lessonId]);

    const rule = async (call) => expect((await call.expect(422)).body.error.code).toBe('FINAL_ASSESSMENT_RULE');
    await rule(agent.post(`${activities}/${lessonId}/module`).send({ moduleId: finalModule(back).id }));
    await rule(agent.post(`${activities}/${quizId}/module`).send({ moduleId: branchesId }));
    await rule(agent.post(`${activities}/${quizId}/move`).send({ direction: 'up' }));
  });

  test('a video lesson needs a link or an uploaded file (uploads arrive in Phase 5)', async () => {
    const { courseId, moduleId } = await makeReadyCourse(agent);
    const add = (values) => agent.post(`${BASE}/${courseId}/modules/${moduleId}/activities`).send({ type: 'video', title: 'Git in 5 minutes', minutes: '5', ...values });
    expect((await add({}).expect(422)).body.error).toEqual({ code: 'VALIDATION_ERROR', field: 'videoFileId', message: 'Upload the video file or enter a video link.' });
    expect((await add({ videoUrl: 'not a link' }).expect(422)).body.error.field).toBe('videoUrl');
    // No file can be uploaded before Phase 5, so every file id is refused.
    expect((await add({ videoFileId: '64b7f0c2a1b2c3d4e5f60718', durationSeconds: '300' }).expect(422)).body.error).toEqual({
      code: 'VALIDATION_ERROR',
      field: 'videoFileId',
      message: 'Upload the video again.',
    });
    const { body } = await add({ videoUrl: 'https://www.youtube.com/watch?v=abc123', keyPoints: 'Commit\nPush' }).expect(201);
    expect(activityOf(body, body.createdId)).toEqual(expect.objectContaining({ videoUrl: 'https://www.youtube.com/watch?v=abc123', videoFile: null, keyPoints: ['Commit', 'Push'] }));
    // It publishes as a live video row.
    await agent.post(`${BASE}/${courseId}/publish`).expect(200);
    expect((await Activity.findById(body.createdId).lean()).type).toBe('video');
  });

  test('completed work cannot be deleted (409 ACTIVITY_IN_USE), not even by publishing a draft without it', async () => {
    const { courseId, moduleId, lessonId } = await makeReadyCourse(agent);
    await agent.post(`${BASE}/${courseId}/publish`).expect(200);
    // A second lesson, so the module is not empty without the first one.
    await agent.post(`${BASE}/${courseId}/modules/${moduleId}/activities`).send(lessonBody({ title: 'Your first commit' })).expect(201);
    await agent.delete(`${BASE}/${courseId}/activities/${lessonId}`).expect(200); // nobody completed it yet: fine in the draft

    pretendCompleted(lessonId);
    const { body } = await agent.post(`${BASE}/${courseId}/publish`).expect(409);
    expect(body.error.code).toBe('ACTIVITY_IN_USE');
    expect(await Activity.exists({ _id: lessonId })).not.toBeNull();

    await agent.delete(`${BASE}/${courseId}/draft`).expect(200);
    expect((await agent.delete(`${BASE}/${courseId}/activities/${lessonId}`).expect(409)).body.error.code).toBe('ACTIVITY_IN_USE');
  });
});

describe('materials', () => {
  test('links and notes: add, edit, move, remove; they publish with the activity', async () => {
    const { courseId, lessonId } = await makeReadyCourse(agent);
    const materials = `${BASE}/${courseId}/activities/${lessonId}/materials`;
    await agent.post(materials).send({ kind: 'link', title: 'Git book', url: 'https://git-scm.com/book' }).expect(201);
    const { body } = await agent.post(materials).send({ kind: 'note', title: 'Tip', text: 'Commit small changes often.' }).expect(201);
    const [link, note] = activityOf(body, lessonId).materials;
    expect(link).toEqual(expect.objectContaining({ kind: 'link', title: 'Git book', url: 'https://git-scm.com/book', fileId: null, text: null, downloadable: false, file: null }));
    expect(note).toEqual(expect.objectContaining({ kind: 'note', text: 'Commit small changes often.', url: null }));
    expect(body.course.materialCount).toBe(2);

    const { body: edited } = await agent.patch(`${materials}/${link.id}`).send({ title: 'Pro Git', url: 'https://git-scm.com/book/en/v2', kind: 'note' }).expect(200);
    expect(activityOf(edited, lessonId).materials[0]).toEqual(expect.objectContaining({ kind: 'link', title: 'Pro Git' })); // the kind stays
    const { body: moved } = await agent.post(`${materials}/${note.id}/move`).send({ direction: 'up' }).expect(200);
    expect(activityOf(moved, lessonId).materials.map((material) => material.kind)).toEqual(['note', 'link']);

    await agent.post(`${BASE}/${courseId}/publish`).expect(200);
    const live = await Activity.findById(lessonId).lean();
    expect(live.materials.map((material) => [String(material._id), material.title])).toEqual([
      [note.id, 'Tip'],
      [link.id, 'Pro Git'],
    ]);

    const { body: removed } = await agent.delete(`${materials}/${note.id}`).expect(200);
    expect(activityOf(removed, lessonId).materials.map((material) => material.id)).toEqual([link.id]);
    expect((await agent.delete(`${materials}/${note.id}`).expect(404)).body.error.code).toBe('MATERIAL_NOT_FOUND');
  });

  test('the content rules of each kind, and 20 materials at most', async () => {
    const { courseId, lessonId } = await makeReadyCourse(agent);
    const materials = `${BASE}/${courseId}/activities/${lessonId}/materials`;
    const problem = async (values, field, message) => {
      expect((await agent.post(materials).send(values).expect(422)).body.error).toEqual({ code: 'VALIDATION_ERROR', field, message });
    };
    await problem({ kind: 'pdf', title: 'Cheat sheet' }, 'fileId', 'Upload the file first.');
    await problem({ kind: 'pdf', title: 'Cheat sheet', fileId: '64b7f0c2a1b2c3d4e5f60718' }, 'fileId', 'Upload the file first.'); // no uploads before Phase 5
    await problem({ kind: 'link', title: 'Git book', url: 'git-scm.com' }, 'url', 'Enter a full link that starts with https://.');
    await problem({ kind: 'note', title: 'Tip', text: 'Hi' }, 'text', 'Write the note (5 characters or more).');
    await problem({ kind: 'poster', title: 'Tip' }, 'kind', 'Choose a material type.');

    for (let index = 1; index <= 20; index += 1) {
      await agent.post(materials).send({ kind: 'link', title: `Link ${index}`, url: `https://example.com/${index}` }).expect(201);
    }
    const { body } = await agent.post(materials).send({ kind: 'link', title: 'One too many', url: 'https://example.com/21' }).expect(409);
    expect(body.error).toEqual({ code: 'TOO_MANY_MATERIALS', field: null, message: 'An item can have 20 materials at most.' });
  });
});
