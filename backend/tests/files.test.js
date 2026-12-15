/**
 * Phase 5: uploads (/api/files), signed links, the type check of the first bytes,
 * the storage status, and course files (materials, videos, thumbnails, copies, release).
 */

const request = require('supertest');
const { createApp } = require('../src/app');
const { File } = require('../src/models');
const { storage } = require('../src/services/storage');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, loginAs } = require('./helpers/factories');
const { BYTES, pathOf, startUpload, putBytes, uploadFile } = require('./helpers/files');
const { BASE, courseBody, allActivities, makeReadyCourse } = require('./helpers/courses');

let app;
let org;

beforeAll(startTestDb);
beforeEach(async () => {
  await clearTestDb();
  app = createApp();
  org = await makeOrg();
});
afterAll(stopTestDb);

const keyOf = async (fileId) => (await File.findById(fileId)).storageKey;

describe('the upload', () => {
  test('start → PUT the bytes → complete gives a ready file; the API never sees the storage key', async () => {
    const agent = await loginAs(app, org.trainer);
    const { body } = await startUpload(agent, { kind: 'pdf', name: 'Git cheat sheet.pdf', size: BYTES.pdf.length, mimeType: 'application/pdf' }).expect(201);
    expect(body.file).toEqual({
      id: expect.any(String),
      name: 'Git cheat sheet.pdf',
      mimeType: 'application/pdf',
      size: BYTES.pdf.length,
      kind: 'pdf',
      status: 'pending',
      uploadedAt: expect.any(String),
      uploadedById: String(org.trainer._id),
    });
    expect(body.upload).toEqual({ url: expect.stringContaining('/api/dev-storage/'), method: 'PUT', headers: { 'Content-Type': 'application/pdf' }, expiresAt: expect.any(String) });
    expect(JSON.stringify(body)).not.toContain('files/'); // no storage key in any answer

    // Nothing arrived yet.
    expect((await agent.post(`/api/files/uploads/${body.file.id}/complete`).expect(409)).body.error.code).toBe('UPLOAD_MISSING');
    await putBytes(app, body.upload, BYTES.pdf).expect(200);
    const { body: file } = await agent.post(`/api/files/uploads/${body.file.id}/complete`).expect(200);
    expect(file.status).toBe('ready');
    // Completing twice is harmless.
    await agent.post(`/api/files/uploads/${body.file.id}/complete`).expect(200);
    // Somebody else cannot complete it.
    await (await loginAs(app, org.otherTrainer)).post(`/api/files/uploads/${body.file.id}/complete`).expect(404);
  });

  test("the kind's rules: size, ending and type (the mock's checkFile)", async () => {
    const agent = await loginAs(app, org.trainer);
    const problem = async (values, status, code, message) => {
      const { body } = await startUpload(agent, values).expect(status);
      expect(body.error).toEqual(expect.objectContaining({ code, ...(message ? { message } : {}) }));
    };
    await problem({ kind: 'pdf', name: 'empty.pdf', size: 0, mimeType: 'application/pdf' }, 422, 'FILE_EMPTY', 'This file is empty.');
    await problem({ kind: 'pdf', name: 'big.pdf', size: 26 * 1024 * 1024, mimeType: 'application/pdf' }, 413, 'FILE_TOO_LARGE', 'The file is 26 MB. The limit is 25 MB.');
    await problem({ kind: 'pdf', name: 'notes.docx', size: 100, mimeType: 'application/pdf' }, 415, 'FILE_TYPE', 'Upload a .pdf file.');
    await problem({ kind: 'thumbnail', name: 'cover.png', size: 100, mimeType: 'image/gif' }, 415, 'FILE_TYPE', 'Upload a .png, .jpg, .jpeg, .webp file.');
    await problem({ kind: 'poster', name: 'a.pdf', size: 100, mimeType: 'application/pdf' }, 422, 'VALIDATION_ERROR', 'This kind of file cannot be uploaded.');
    const extra = await agent.post('/api/files/uploads').send({ kind: 'pdf', name: 'a.pdf', size: 100, mimeType: 'application/pdf', path: '/etc' }).expect(422);
    expect(extra.body.error.message).toBe('Unknown field: path.');
    // An empty browser type: the ending decides, and the stored type comes from it.
    const { body } = await startUpload(agent, { kind: 'pdf', name: 'scan.PDF', size: 100, mimeType: '' }).expect(201);
    expect(body.file.mimeType).toBe('application/pdf');
    // The "file" kind takes any type.
    await startUpload(agent, { kind: 'file', name: 'starter.zip', size: 100, mimeType: 'application/zip' }).expect(201);
  });

  test('complete checks the first bytes: a renamed program is deleted (415)', async () => {
    const agent = await loginAs(app, org.trainer);
    const { body } = await startUpload(agent, { kind: 'pdf', name: 'invoice.pdf', size: BYTES.exe.length, mimeType: 'application/pdf' }).expect(201);
    await putBytes(app, body.upload, BYTES.exe).expect(200);
    const { body: answer } = await agent.post(`/api/files/uploads/${body.file.id}/complete`).expect(415);
    expect(answer.error).toEqual({ code: 'FILE_TYPE', field: 'file', message: 'This file is not a real .pdf file.' });
    const row = await File.findById(body.file.id);
    expect(row.status).toBe('deleted');
    expect(storage._has(row.storageKey)).toBe(false);
    await agent.get(`/api/files/${body.file.id}/url`).expect(404);
  });

  test('the signed upload link: only the signed type and size, not after it expires, not forged', async () => {
    const agent = await loginAs(app, org.trainer);
    const { body } = await startUpload(agent, { kind: 'pdf', name: 'notes.pdf', size: BYTES.pdf.length, mimeType: 'application/pdf' }).expect(201);
    await putBytes(app, body.upload, BYTES.pdf, 'text/html').expect(403); // another type
    await putBytes(app, body.upload, Buffer.concat([BYTES.pdf, Buffer.from('more')])).expect(403); // another size
    const forged = body.upload.url.replace(/.$/, (last) => (last === 'A' ? 'B' : 'A'));
    await request(app).put(pathOf(forged)).set('Content-Type', 'application/pdf').send(BYTES.pdf).expect(403);
    // An expired link.
    jest.useFakeTimers({ now: Date.now() + 11 * 60 * 1000, doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'] });
    try {
      await putBytes(app, body.upload, BYTES.pdf).expect(403);
    } finally {
      jest.useRealTimers();
    }
    await putBytes(app, body.upload, BYTES.pdf).expect(200);
  });

  test('uploads are rate limited per user', async () => {
    const agent = await loginAs(app, org.trainee);
    const values = { kind: 'file', name: 'a.txt', size: 10, mimeType: 'text/plain' };
    for (let index = 0; index < 100; index += 1) await startUpload(agent, values).expect(201);
    expect((await startUpload(agent, values).expect(429)).body.error.code).toBe('RATE_LIMITED');
    // Another person has their own count.
    await startUpload(await loginAs(app, org.otherTrainee), values).expect(201);
  });
});

describe('signed download links', () => {
  test('the uploader gets a link; anyone else gets 404; download=1 saves the file', async () => {
    const agent = await loginAs(app, org.trainer);
    const file = await uploadFile(app, agent, { name: 'Résumé "final".pdf' });
    const { body } = await agent.get(`/api/files/${file.id}/url`).expect(200);
    expect(body).toEqual({ url: expect.any(String), file: expect.objectContaining({ id: file.id, status: 'ready' }), expiresAt: expect.any(String) });
    const view = await request(app).get(pathOf(body.url)).expect(200);
    expect(view.headers['content-type']).toBe('application/pdf');
    expect(view.headers['content-disposition']).toMatch(/^inline; filename="R_sum_ _final_.pdf"; filename\*=UTF-8''R%C3%A9sum%C3%A9%20%22final%22.pdf$/);
    expect(Buffer.from(view.body).equals(BYTES.pdf)).toBe(true);

    const { body: save } = await agent.get(`/api/files/${file.id}/url?download=1`).expect(200);
    expect((await request(app).get(pathOf(save.url)).expect(200)).headers['content-disposition']).toMatch(/^attachment;/);

    for (const other of [org.otherTrainer, org.trainee, org.manager]) {
      const { body: refused } = await (await loginAs(app, other)).get(`/api/files/${file.id}/url`).expect(404);
      expect(refused.error).toEqual({ code: 'FILE_NOT_FOUND', field: null, message: 'This file does not exist, or you cannot open it.' });
    }
    await agent.get('/api/files/not-an-id/url').expect(404);
    await request(app).get(`/api/files/${file.id}/url`).expect(401);
  });

  test('a pdf link lasts STORAGE_DOWNLOAD_URL_SECONDS; a video link to watch lasts 4 hours, a video download the normal time', async () => {
    const agent = await loginAs(app, org.trainer);
    const secondsLeft = (body) => (new Date(body.expiresAt).getTime() - Date.now()) / 1000;
    const pdf = await uploadFile(app, agent);
    const { body: pdfLink } = await agent.get(`/api/files/${pdf.id}/url`).expect(200);
    expect(secondsLeft(pdfLink)).toBeLessThanOrEqual(300);
    const video = await uploadFile(app, agent, { kind: 'video', name: 'intro.mp4', bytes: BYTES.mp4, mimeType: 'video/mp4' });
    const { body: watch } = await agent.get(`/api/files/${video.id}/url`).expect(200);
    expect(secondsLeft(watch)).toBeGreaterThan(4 * 60 * 60 - 60);
    const { body: save } = await agent.get(`/api/files/${video.id}/url?download=1`).expect(200);
    expect(secondsLeft(save)).toBeLessThanOrEqual(300);
  });

  test('storage status says which storage runs', async () => {
    const agent = await loginAs(app, org.trainee);
    expect((await agent.get('/api/storage/status').expect(200)).body).toEqual({ connected: false, provider: 'memory' });
  });

  test('delete: the uploader removes an unused file; a file in use stays (409)', async () => {
    const agent = await loginAs(app, org.trainer);
    const spare = await uploadFile(app, agent);
    await (await loginAs(app, org.otherTrainer)).delete(`/api/files/${spare.id}`).expect(404);
    expect((await agent.delete(`/api/files/${spare.id}`).expect(200)).body).toEqual({ id: spare.id });
    await agent.get(`/api/files/${spare.id}/url`).expect(404);

    const { courseId, lessonId } = await makeReadyCourse(agent);
    const used = await uploadFile(app, agent);
    await agent.post(`${BASE}/${courseId}/activities/${lessonId}/materials`).send({ kind: 'pdf', title: 'Cheat sheet', fileId: used.id }).expect(201);
    expect((await agent.delete(`/api/files/${used.id}`).expect(409)).body.error.code).toBe('FILE_IN_USE');
  });
});

describe('course files', () => {
  test('a PDF material: only your own upload of the right kind; who may open it follows the course', async () => {
    const trainer = await loginAs(app, org.trainer);
    const { courseId, lessonId } = await makeReadyCourse(trainer);
    const materials = `${BASE}/${courseId}/activities/${lessonId}/materials`;
    const pdf = await uploadFile(app, trainer);

    // Someone else's upload, or a file of another kind, is refused.
    const othersPdf = await uploadFile(app, await loginAs(app, org.otherTrainer));
    const video = await uploadFile(app, trainer, { kind: 'video', name: 'intro.mp4', bytes: BYTES.mp4, mimeType: 'video/mp4' });
    for (const fileId of [othersPdf.id, video.id]) {
      expect((await trainer.post(materials).send({ kind: 'pdf', title: 'Cheat sheet', fileId }).expect(422)).body.error).toEqual({
        code: 'VALIDATION_ERROR',
        field: 'fileId',
        message: 'Upload the file first.',
      });
    }
    const { body } = await trainer.post(materials).send({ kind: 'pdf', title: 'Cheat sheet', fileId: pdf.id, downloadable: false }).expect(201);
    const material = allActivities(body).find((activity) => activity.id === lessonId).materials[0];
    expect(material).toEqual(expect.objectContaining({ kind: 'pdf', fileId: pdf.id, downloadable: false, file: expect.objectContaining({ id: pdf.id, name: 'notes.pdf', kind: 'pdf' }) }));

    // In the draft only: the course's trainer and admins.
    const opens = async (user) => (await (await loginAs(app, user)).get(`/api/files/${pdf.id}/url`)).status;
    expect(await opens(org.admin)).toBe(200);
    expect(await opens(org.otherTrainer)).toBe(404);
    expect(await opens(org.manager)).toBe(404);
    // Published: managers and trainers may open it too. Trainees need the course (Phase 6).
    await trainer.post(`${BASE}/${courseId}/publish`).expect(200);
    expect(await opens(org.manager)).toBe(200);
    expect(await opens(org.otherTrainer)).toBe(200);
    expect(await opens(org.trainee)).toBe(404);
  });

  test('a video lesson with an uploaded file needs its length; it publishes', async () => {
    const trainer = await loginAs(app, org.trainer);
    const { courseId, moduleId } = await makeReadyCourse(trainer);
    const video = await uploadFile(app, trainer, { kind: 'video', name: 'intro.mp4', bytes: BYTES.mp4, mimeType: 'video/mp4' });
    const add = (values) => trainer.post(`${BASE}/${courseId}/modules/${moduleId}/activities`).send({ type: 'video', title: 'Intro video', minutes: '5', videoFileId: video.id, ...values });
    expect((await add({}).expect(422)).body.error.field).toBe('durationSeconds');
    const { body } = await add({ durationSeconds: '95' }).expect(201);
    expect(allActivities(body).find((activity) => activity.id === body.createdId).videoFile).toEqual(expect.objectContaining({ id: video.id, kind: 'video' }));
    await trainer.post(`${BASE}/${courseId}/publish`).expect(200);
  });

  test('the course picture: set, replace (the old one goes once nothing shows it), remove', async () => {
    const trainer = await loginAs(app, org.trainer);
    const { courseId } = await makeReadyCourse(trainer);
    const png = (name) => uploadFile(app, trainer, { kind: 'thumbnail', name, bytes: BYTES.png, mimeType: 'image/png' });
    const first = await png('cover.png');
    const pdf = await uploadFile(app, trainer);
    expect((await trainer.put(`${BASE}/${courseId}/thumbnail`).send({ fileId: pdf.id }).expect(422)).body.error).toEqual({
      code: 'VALIDATION_ERROR',
      field: 'fileId',
      message: 'Upload the picture again.',
    });
    const { body } = await trainer.put(`${BASE}/${courseId}/thumbnail`).send({ fileId: first.id }).expect(200);
    expect(body.course.thumbnail).toEqual(expect.objectContaining({ id: first.id, kind: 'thumbnail' }));
    await trainer.post(`${BASE}/${courseId}/publish`).expect(200);
    // A published course's picture: every logged-in user may open it (catalogue cards).
    await (await loginAs(app, org.trainee)).get(`/api/files/${first.id}/url`).expect(200);

    // Replace it in the draft: the live course still shows the old picture, so it stays.
    const second = await png('cover-2.png');
    await trainer.put(`${BASE}/${courseId}/thumbnail`).send({ fileId: second.id }).expect(200);
    expect(storage._has(await keyOf(first.id))).toBe(true);
    // After publish nothing shows the old picture: it is deleted.
    await trainer.post(`${BASE}/${courseId}/publish`).expect(200);
    expect((await File.findById(first.id)).status).toBe('deleted');
    expect(storage._has(await keyOf(first.id))).toBe(false);
    // Remove the picture in the draft: the live course still shows it, so it stays.
    const { body: removed } = await trainer.put(`${BASE}/${courseId}/thumbnail`).send({ fileId: null }).expect(200);
    expect(removed.course.thumbnail).toBeNull();
    expect((await File.findById(second.id)).status).toBe('ready');
  });

  test('a file only in a draft is deleted when the draft lets it go; a file the live course uses stays', async () => {
    const trainer = await loginAs(app, org.trainer);
    const { courseId, lessonId } = await makeReadyCourse(trainer);
    const materials = `${BASE}/${courseId}/activities/${lessonId}/materials`;
    const live = await uploadFile(app, trainer, { name: 'live.pdf' });
    await trainer.post(materials).send({ kind: 'pdf', title: 'Live sheet', fileId: live.id }).expect(201);
    await trainer.post(`${BASE}/${courseId}/publish`).expect(200);

    // A draft-only file, then discard: it is deleted.
    const draftOnly = await uploadFile(app, trainer, { name: 'draft.pdf' });
    await trainer.post(materials).send({ kind: 'pdf', title: 'Draft sheet', fileId: draftOnly.id }).expect(201);
    await trainer.delete(`${BASE}/${courseId}/draft`).expect(200);
    expect((await File.findById(draftOnly.id)).status).toBe('deleted');
    expect(storage._has(await keyOf(draftOnly.id))).toBe(false);

    // Remove the live material in a draft: trainees still see it, so the file stays until publish.
    const { body } = await trainer.get(`${BASE}/${courseId}`).expect(200);
    const material = allActivities(body).find((activity) => activity.id === lessonId).materials[0];
    await trainer.delete(`${materials}/${material.id}`).expect(200);
    expect((await File.findById(live.id)).status).toBe('ready');
    // Replace a file: a new upload with the same material.
    await trainer.delete(`${BASE}/${courseId}/draft`).expect(200);
    const newer = await uploadFile(app, trainer, { name: 'live-v2.pdf' });
    const { body: replaced } = await trainer.patch(`${materials}/${material.id}`).send({ title: 'Live sheet', fileId: newer.id }).expect(200);
    const after = allActivities(replaced).find((activity) => activity.id === lessonId).materials[0];
    expect(after).toEqual(expect.objectContaining({ fileId: newer.id, replacedAt: expect.any(String) }));
    expect((await File.findById(live.id)).status).toBe('ready'); // the live course still shows it
  });

  test('duplicating a course copies its files (new ids, new bytes); deleting a draft course releases them', async () => {
    const trainer = await loginAs(app, org.trainer);
    const { courseId, lessonId } = await makeReadyCourse(trainer);
    const pdf = await uploadFile(app, trainer);
    await trainer.post(`${BASE}/${courseId}/activities/${lessonId}/materials`).send({ kind: 'pdf', title: 'Cheat sheet', fileId: pdf.id }).expect(201);

    const { body: copy } = await trainer.post(`${BASE}/${courseId}/duplicate`).expect(201);
    const copied = allActivities(copy).flatMap((activity) => activity.materials)[0];
    expect(copied.fileId).not.toBe(pdf.id);
    expect(copied.file).toEqual(expect.objectContaining({ name: 'notes.pdf' }));
    expect(storage._has(await keyOf(copied.fileId))).toBe(true);

    await trainer.delete(`${BASE}/${copy.course.id}`).expect(200);
    expect((await File.findById(copied.fileId)).status).toBe('deleted');
    expect((await File.findById(pdf.id)).status).toBe('ready'); // the original is untouched
  });

  test('a course may keep a file it already uses, even one another person uploaded', async () => {
    const trainer = await loginAs(app, org.trainer);
    const { courseId, moduleId } = await makeReadyCourse(trainer, { title: 'Docker Intro' });
    const video = await uploadFile(app, trainer, { kind: 'video', name: 'intro.mp4', bytes: BYTES.mp4, mimeType: 'video/mp4' });
    const { body } = await trainer
      .post(`${BASE}/${courseId}/modules/${moduleId}/activities`)
      .send({ type: 'video', title: 'Intro video', minutes: '5', videoFileId: video.id, durationSeconds: '60' })
      .expect(201);
    // The admin edits the lesson and keeps the trainer's video.
    const admin = await loginAs(app, org.admin);
    await admin
      .patch(`${BASE}/${courseId}/activities/${body.createdId}`)
      .send({ type: 'video', title: 'Intro video (edited)', minutes: '5', videoFileId: video.id, durationSeconds: '60' })
      .expect(200);
    // Another course of the same trainer cannot borrow a file of someone else.
    const otherTrainer = await loginAs(app, org.otherTrainer);
    const { body: created } = await otherTrainer.post(BASE).send(courseBody({ title: 'Kubernetes Intro' })).expect(201);
    const { body: withModule } = await otherTrainer.post(`${BASE}/${created.course.id}/modules`).send({ title: 'Start' }).expect(201);
    await otherTrainer
      .post(`${BASE}/${created.course.id}/modules/${withModule.modules[0].id}/activities`)
      .send({ type: 'video', title: 'Borrowed video', minutes: '5', videoFileId: video.id, durationSeconds: '60' })
      .expect(422);
  });
});
