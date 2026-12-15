/**
 * Phase 5: resources for one trainee (/api/users/:userId/resources, /api/trainee-resources),
 * their PDFs (who may open them) and the delete rule for people with resources.
 */

const { createApp } = require('../src/app');
const { File, TraineeResource } = require('../src/models');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, loginAs } = require('./helpers/factories');
const { uploadFile } = require('./helpers/files');
const { BASE, makeReadyCourse } = require('./helpers/courses');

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
const pdfBody = (fileId, overrides = {}) => ({ kind: 'pdf', title: 'Leave policy', categoryId: 'policy', fileId, downloadable: false, instructions: 'Read before Friday.', ...overrides });
const linkBody = (overrides = {}) => ({ kind: 'link', title: 'Git handbook', categoryId: 'guide', url: 'https://docs.github.com/en/get-started', ...overrides });

describe('adding and listing', () => {
  test("the trainee's manager adds a PDF; the trainee sees it and opens it (the first open is saved)", async () => {
    const manager = await loginAs(app, org.manager);
    const pdf = await uploadFile(app, manager, { name: 'leave-policy.pdf' });
    const { body: added } = await manager.post(`/api/users/${id(org.trainee)}/resources`).send(pdfBody(pdf.id)).expect(201);
    expect(added).toEqual({
      id: expect.any(String),
      traineeId: id(org.trainee),
      kind: 'pdf',
      kindLabel: 'PDF file',
      url: null,
      trainee: { id: id(org.trainee), name: 'Rahul Mehta', role: 'employee' },
      title: 'Leave policy',
      description: '',
      categoryId: 'policy',
      categoryLabel: 'Policy',
      downloadable: false,
      instructions: 'Read before Friday.',
      file: { id: pdf.id, name: 'leave-policy.pdf', size: pdf.size, mimeType: 'application/pdf' },
      addedBy: { id: id(org.manager), name: 'Vikram Shah', role: 'manager' },
      addedAt: expect.any(String),
      updatedAt: null,
      openedAt: null,
      permissions: { canRemove: true, canEdit: true },
    });

    const trainee = await loginAs(app, org.trainee);
    const { body: list } = await trainee.get(`/api/users/${id(org.trainee)}/resources`).expect(200);
    expect(list.trainee).toEqual({ id: id(org.trainee), name: 'Rahul Mehta' });
    expect(list.items.map((item) => item.id)).toEqual([added.id]);
    expect(list.permissions).toEqual({ canAdd: false });
    expect(list.items[0].permissions).toEqual({ canRemove: false, canEdit: false });

    const { body: opened } = await trainee.post(`/api/trainee-resources/${added.id}/open`).expect(200);
    expect(opened.openedAt).toEqual(expect.any(String));
    const { body: again } = await trainee.post(`/api/trainee-resources/${added.id}/open`).expect(200);
    expect(again.openedAt).toBe(opened.openedAt);
    // Only the trainee opens it.
    await manager.post(`/api/trainee-resources/${added.id}/open`).expect(404);
  });

  test('who may open the PDF: the trainee and the people who see their profile; nobody else', async () => {
    const trainer = await loginAs(app, org.trainer);
    const pdf = await uploadFile(app, trainer);
    await trainer.post(`/api/users/${id(org.trainee)}/resources`).send(pdfBody(pdf.id)).expect(201);
    // A published course with a file exists too: it must not open unrelated files to managers or trainers.
    const { courseId, lessonId } = await makeReadyCourse(trainer);
    const coursePdf = await uploadFile(app, trainer, { name: 'course.pdf' });
    await trainer.post(`${BASE}/${courseId}/activities/${lessonId}/materials`).send({ kind: 'pdf', title: 'Sheet', fileId: coursePdf.id }).expect(201);
    await trainer.post(`${BASE}/${courseId}/publish`).expect(200);

    const opens = async (user) => (await (await loginAs(app, user)).get(`/api/files/${pdf.id}/url`)).status;
    expect(await opens(org.trainee)).toBe(200);
    expect(await opens(org.manager)).toBe(200);
    expect(await opens(org.admin)).toBe(200);
    expect(await opens(org.otherManager)).toBe(404);
    expect(await opens(org.otherTrainer)).toBe(404);
    expect(await opens(org.otherTrainee)).toBe(404);
  });

  test('the rules: only the manager, trainer or an admin adds; titles are unique per trainee; a PDF needs its own upload', async () => {
    const manager = await loginAs(app, org.manager);
    // Another team's trainee: the profile is not visible, so 404.
    expect((await manager.post(`/api/users/${id(org.otherTrainee)}/resources`).send(linkBody()).expect(404)).body.error.code).toBe('USER_NOT_FOUND');
    // A trainer in the manager's team is not a trainee: 403.
    expect((await manager.post(`/api/users/${id(org.trainer)}/resources`).send(linkBody()).expect(403)).body.error.message).toBe(
      'Only the trainee’s manager, trainer or an admin can add resources.',
    );
    await (await loginAs(app, org.trainee)).post(`/api/users/${id(org.trainee)}/resources`).send(linkBody()).expect(403);

    await manager.post(`/api/users/${id(org.trainee)}/resources`).send(linkBody()).expect(201);
    expect((await manager.post(`/api/users/${id(org.trainee)}/resources`).send(linkBody({ title: 'GIT HANDBOOK' })).expect(409)).body.error).toEqual({
      code: 'RESOURCE_EXISTS',
      field: 'title',
      message: 'Rahul Mehta already has a resource with this title.',
    });

    const problem = async (values, field, message) => {
      expect((await manager.post(`/api/users/${id(org.trainee)}/resources`).send(values).expect(422)).body.error).toEqual({ code: 'VALIDATION_ERROR', field, message });
    };
    await problem(pdfBody(null), 'fileId', 'Upload the PDF first.');
    const othersPdf = await uploadFile(app, await loginAs(app, org.otherManager));
    await problem(pdfBody(othersPdf.id), 'fileId', 'Upload the PDF first.');
    await problem(linkBody({ url: 'not a link' }), 'url', 'Enter a web address that starts with https://');
    await problem(linkBody({ categoryId: 'misc' }), 'categoryId', 'Choose a category.');
  });
});

describe('editing and removing', () => {
  test('a new PDF replaces the old file (deleted); a PDF changed into a link lets go of its file', async () => {
    const manager = await loginAs(app, org.manager);
    const first = await uploadFile(app, manager, { name: 'v1.pdf' });
    const { body: added } = await manager.post(`/api/users/${id(org.trainee)}/resources`).send(pdfBody(first.id)).expect(201);

    // No new file: the PDF keeps its file.
    const { body: kept } = await manager.patch(`/api/trainee-resources/${added.id}`).send(pdfBody(undefined, { title: 'Leave policy 2027' })).expect(200);
    expect(kept.file.id).toBe(first.id);
    expect(kept.updatedAt).toEqual(expect.any(String));

    const second = await uploadFile(app, manager, { name: 'v2.pdf' });
    const { body: replaced } = await manager.patch(`/api/trainee-resources/${added.id}`).send(pdfBody(second.id)).expect(200);
    expect(replaced.file.id).toBe(second.id);
    expect((await File.findById(first.id)).status).toBe('deleted');

    const { body: asLink } = await manager.patch(`/api/trainee-resources/${added.id}`).send(linkBody()).expect(200);
    expect(asLink).toEqual(expect.objectContaining({ kind: 'link', file: null, url: 'https://docs.github.com/en/get-started' }));
    expect((await File.findById(second.id)).status).toBe('deleted');
    // Back to a PDF: a file is needed again.
    expect((await manager.patch(`/api/trainee-resources/${added.id}`).send(pdfBody(undefined)).expect(422)).body.error.field).toBe('fileId');
  });

  test('remove: the manager, trainer or an admin; the file goes too; others 403 or 404', async () => {
    const trainer = await loginAs(app, org.trainer);
    const pdf = await uploadFile(app, trainer);
    const { body: added } = await trainer.post(`/api/users/${id(org.trainee)}/resources`).send(pdfBody(pdf.id)).expect(201);
    await (await loginAs(app, org.trainee)).delete(`/api/trainee-resources/${added.id}`).expect(403);
    await (await loginAs(app, org.otherManager)).delete(`/api/trainee-resources/${added.id}`).expect(404);
    expect((await trainer.delete(`/api/trainee-resources/${added.id}`).expect(200)).body).toEqual({ id: added.id });
    expect(await TraineeResource.countDocuments()).toBe(0);
    expect((await File.findById(pdf.id)).status).toBe('deleted');
  });

  test('people with trainee resources have history: they cannot be deleted', async () => {
    const manager = await loginAs(app, org.manager);
    await manager.post(`/api/users/${id(org.trainee)}/resources`).send(linkBody()).expect(201);
    const admin = await loginAs(app, org.admin);
    const { body } = await admin.delete(`/api/admin/users/${id(org.trainee)}`).expect(409);
    expect(body.error.code).toBe('HAS_HISTORY');
    expect(body.error.message).toContain('trainee resources');
  });
});

describe('the staff list', () => {
  test('every resource of the trainees a staff member sees, with filters; trainees get 403', async () => {
    const manager = await loginAs(app, org.manager);
    await manager.post(`/api/users/${id(org.trainee)}/resources`).send(linkBody()).expect(201);
    await manager.post(`/api/users/${id(org.trainee)}/resources`).send(linkBody({ kind: 'video', title: 'Branching video', url: 'https://www.youtube.com/watch?v=abc' })).expect(201);
    const otherManager = await loginAs(app, org.otherManager);
    await otherManager.post(`/api/users/${id(org.otherTrainee)}/resources`).send(linkBody({ title: 'Sales deck' })).expect(201);

    const { body } = await manager.get('/api/trainee-resources').expect(200);
    expect(body.items.map((item) => item.title)).toEqual(['Branching video', 'Git handbook']);
    expect(body.total).toBe(2);
    expect(body.trainees).toEqual([{ id: id(org.trainee), name: 'Rahul Mehta' }]);
    const titles = async (agent, query) => (await agent.get(`/api/trainee-resources${query}`).expect(200)).body.items.map((item) => item.title);
    expect(await titles(manager, '?kind=video')).toEqual(['Branching video']);
    expect(await titles(manager, '?search=rahul')).toEqual(['Branching video', 'Git handbook']); // the trainee's name
    expect(await titles(manager, `?traineeId=${id(org.otherTrainee)}`)).toEqual([]); // not in the team
    expect(await titles(await loginAs(app, org.admin), '?search=deck')).toEqual(['Sales deck']);
    expect(await titles(await loginAs(app, org.trainer), '')).toEqual(['Branching video', 'Git handbook']);
    expect((await (await loginAs(app, org.trainee)).get('/api/trainee-resources').expect(403)).body.error.message).toBe('Only staff can see the resources of trainees.');
  });
});
