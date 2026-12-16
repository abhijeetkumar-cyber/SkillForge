/**
 * Regression tests of the security, integrity and scalability audit of 2026-12-15
 * (docs/plans/2026-12-15-security-audit.md). One describe block per finding; each test shows
 * that the unauthorised request is refused and that nothing protected is returned or changed.
 */

const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const { createApp } = require('../src/app');
const { proxyGuard } = require('../src/middleware/proxyGuard');
const { createRateLimiters } = require('../src/middleware/rateLimits');
const { redactUrl } = require('../src/utils/logger');
const { User, Session, Invitation, TrainerAssignment, Enrollment, Course, QuizAttempt, AuditLog, LearningPath, File, Group } = require('../src/models');
const { checkIntegrity } = require('../scripts/check-integrity');
const { requireResetConfirmation } = require('../scripts/seed-dev');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, makeUser, loginAs, lastEmailTo, tokenInEmail, PASSWORD } = require('./helpers/factories');
const { BASE, courseBody, makePublishedCourse } = require('./helpers/courses');
const { startUpload, uploadFile, pathOf } = require('./helpers/files');
const L = require('./helpers/learning');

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
const COOKIE = 'sf_session';
const cookieOf = (res) => (res.headers['set-cookie'] ?? []).find((line) => line.startsWith(`${COOKIE}=`))?.split(';')[0];

describe('M-1: tokens never reach the request log', () => {
  test('an invite token in the path becomes [token]; the query string is dropped', () => {
    const token = 'a'.repeat(43);
    expect(redactUrl(`/api/invites/${token}`)).toBe('/api/invites/[token]');
    expect(redactUrl(`/api/invites/${token}/accept`)).toBe('/api/invites/[token]/accept');
    expect(redactUrl('/api/dev-storage/x?sig=secret&exp=1')).toBe('/api/dev-storage/x');
    // An ObjectId (24 hex characters) is not a token and stays.
    expect(redactUrl('/api/users/6b20fbb540186256ddb43989/profile')).toBe('/api/users/6b20fbb540186256ddb43989/profile');
  });
});

describe('M-2: the client IP for rate limits comes from the proxy', () => {
  const run = (headers) => {
    const req = { method: 'GET', path: '/api/x', socket: { remoteAddress: '10.0.0.1' }, get: (name) => headers[name.toLowerCase()] };
    let error;
    proxyGuard({ isProduction: true, proxySecret: 's'.repeat(32) })(req, {}, (err) => (error = err));
    return { req, error };
  };

  test('X-SF-Client-IP is used after the secret matches; a value that is not an IP is ignored', () => {
    expect(run({ 'x-proxy-secret': 's'.repeat(32), 'x-sf-client-ip': '203.0.113.7', 'cf-connecting-ip': '2a06:98c0:3600::103' }).req.clientIp).toBe('203.0.113.7');
    expect(run({ 'x-proxy-secret': 's'.repeat(32), 'x-sf-client-ip': 'evil', 'cf-connecting-ip': '198.51.100.2' }).req.clientIp).toBe('198.51.100.2');
  });

  test('without the secret the request is refused and no header is trusted', () => {
    const { req, error } = run({ 'x-sf-client-ip': '203.0.113.7' });
    expect(error.status).toBe(403);
    expect(req.clientIp).toBeUndefined();
  });
});

describe('M-3: failed logins for one account are limited across all IPs', () => {
  // A small app with the real limiter; the test sets the client IP of each request.
  function limiterApp() {
    const limits = createRateLimiters();
    const small = express();
    small.use(express.json());
    small.use((req, res, next) => {
      req.clientIp = req.get('x-test-ip');
      next();
    });
    small.post('/login', limits.loginPerAccount, (req, res) => (req.body.password === 'right' ? res.status(200).end() : res.status(401).end()));
    return small;
  }

  test('20 failures from 20 IPs lock that email for a while; another email still works; a correct login is not counted', async () => {
    const small = limiterApp();
    for (let n = 1; n <= 20; n += 1) {
      await request(small).post('/login').set('x-test-ip', `198.51.100.${n}`).send({ email: 'Target@Test.dev', password: 'wrong' }).expect(401);
    }
    const locked = await request(small).post('/login').set('x-test-ip', '198.51.100.99').send({ email: 'target@test.dev', password: 'wrong' }).expect(429);
    expect(locked.body.error.code).toBe('RATE_LIMITED');
    await request(small).post('/login').set('x-test-ip', '198.51.100.99').send({ email: 'other@test.dev', password: 'wrong' }).expect(401);

    const fresh = limiterApp();
    for (let n = 1; n <= 25; n += 1) await request(fresh).post('/login').send({ email: 'ok@test.dev', password: 'right' }).expect(200);
  });
});

describe('L-1, L-2: sessions are renewed on login and on a password change', () => {
  test('a login ends the session the browser already had', async () => {
    const first = await request(app).post('/api/auth/login').send({ email: org.trainee.email, password: PASSWORD }).expect(200);
    const oldCookie = cookieOf(first);
    const second = await request(app).post('/api/auth/login').set('Cookie', oldCookie).send({ email: org.trainee.email, password: PASSWORD }).expect(200);
    expect(cookieOf(second)).not.toBe(oldCookie);
    await request(app).get('/api/auth/me').set('Cookie', oldCookie).expect(401);
    await request(app).get('/api/auth/me').set('Cookie', cookieOf(second)).expect(200);
    expect(await Session.countDocuments({ userId: org.trainee._id })).toBe(1);
  });

  test('a password change gives this browser a new session; a copy of the old cookie stops working', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: org.trainee.email, password: PASSWORD }).expect(200);
    const stolen = cookieOf(login);
    const changed = await request(app)
      .post('/api/auth/password/change')
      .set('Cookie', stolen)
      .send({ currentPassword: PASSWORD, newPassword: 'NewPass123', confirmPassword: 'NewPass123' })
      .expect(204);
    const renewed = cookieOf(changed);
    expect(renewed).toBeTruthy();
    expect(renewed).not.toBe(stolen);
    await request(app).get('/api/auth/me').set('Cookie', stolen).expect(401);
    await request(app).get('/api/auth/me').set('Cookie', renewed).expect(200);
  });

  test('wrong current passwords are limited per user (10 in 15 minutes)', async () => {
    const agent = await loginAs(app, org.trainee);
    for (let n = 0; n < 10; n += 1) {
      await agent.post('/api/auth/password/change').send({ currentPassword: 'Wrong1234', newPassword: 'NewPass123', confirmPassword: 'NewPass123' }).expect(422);
    }
    await agent.post('/api/auth/password/change').send({ currentPassword: PASSWORD, newPassword: 'NewPass123', confirmPassword: 'NewPass123' }).expect(429);
  });
});

describe('Audit log: logout and blocked logins are recorded, without secrets', () => {
  test('logout, and a login to a deactivated account', async () => {
    const agent = await loginAs(app, org.trainee);
    await agent.post('/api/auth/logout').expect(204);
    await User.updateOne({ _id: org.otherTrainee._id }, { $set: { status: 'deactivated' } });
    await request(app).post('/api/auth/login').send({ email: org.otherTrainee.email, password: PASSWORD }).expect(403);
    const rows = await AuditLog.find({ action: mongoose.trusted({ $in: ['auth.logout', 'auth.login.blocked'] }) }).lean();
    expect(rows.map((row) => [row.action, row.target.id]).sort()).toEqual(
      [
        ['auth.login.blocked', id(org.otherTrainee)],
        ['auth.logout', id(org.trainee)],
      ].sort(),
    );
    expect(JSON.stringify(await AuditLog.find().lean())).not.toContain(PASSWORD);
  });
});

describe('M-6: an invite is checked again when it is accepted', () => {
  const inviteBody = (extra = {}) => ({ name: 'New Person', email: 'new.person@test.dev', role: 'employee', departmentId: id(org.department), jobTitle: 'Analyst', managerId: id(org.manager), trainerId: id(org.trainer), ...extra });
  // From the email, like the invited person (a manager's answer has no link).
  const tokenOf = (invite) => tokenInEmail(lastEmailTo(invite.email), 'invite');
  const accept = (token) => request(app).post(`/api/invites/${token}/accept`).send({ password: 'Orchid-4821', confirmPassword: 'Orchid-4821', acceptTerms: true });

  test('the manager of the invite was deactivated: refused, no account, the invite stays unused', async () => {
    const admin = await loginAs(app, org.admin);
    const { body: invite } = await admin.post('/api/invites').send(inviteBody()).expect(201);
    await User.updateOne({ _id: org.manager._id }, { $set: { status: 'deactivated' } });
    const res = await accept(tokenOf(invite)).expect(410);
    expect(res.body.error.code).toBe('INVITE_OUTDATED');
    expect(await User.exists({ email: 'new.person@test.dev' })).toBeNull();
    expect((await Invitation.findById(invite.id)).status).toBe('pending');
  });

  test('the inviter was deactivated: refused', async () => {
    const manager = await loginAs(app, org.manager);
    const { body: invite } = await manager.post('/api/invites').send(inviteBody()).expect(201);
    await User.updateOne({ _id: org.manager._id }, { $set: { status: 'deactivated' } });
    await accept(tokenOf(invite)).expect(410);
  });

  test('the trainer left: the account is made without a trainer and without a trainer row', async () => {
    const admin = await loginAs(app, org.admin);
    const { body: invite } = await admin.post('/api/invites').send(inviteBody()).expect(201);
    await User.updateOne({ _id: org.trainer._id }, { $set: { status: 'deactivated' } });
    await accept(tokenOf(invite)).expect(201);
    const person = await User.findOne({ email: 'new.person@test.dev' });
    expect(person.trainerId).toBeNull();
    expect(await TrainerAssignment.exists({ traineeId: person._id })).toBeNull();
  });

  test('a used link cannot be used again', async () => {
    const admin = await loginAs(app, org.admin);
    const { body: invite } = await admin.post('/api/invites').send(inviteBody()).expect(201);
    const token = tokenOf(invite);
    await accept(token).expect(201);
    expect((await accept(token).expect(409)).body.error.code).toBe('INVITE_ALREADY_USED');
  });
});

describe('M-4, M-5: uploads', () => {
  test('a trainee may upload only hand-in files', async () => {
    const trainee = await loginAs(app, org.trainee);
    for (const [kind, name, mimeType] of [
      ['video', 'a.mp4', 'video/mp4'],
      ['thumbnail', 'a.png', 'image/png'],
      ['pdf', 'a.pdf', 'application/pdf'],
      ['slides', 'a.pdf', 'application/pdf'],
    ]) {
      expect((await startUpload(trainee, { kind, name, size: 100, mimeType }).expect(403)).body.error.code).toBe('FORBIDDEN');
    }
    await startUpload(trainee, { kind: 'file', name: 'work.zip', size: 100, mimeType: 'application/zip' }).expect(201);
    expect(await File.countDocuments({ uploadedById: org.trainee._id })).toBe(1);
  });

  test('a trainee can start at most 500 MB of uploads in 24 hours', async () => {
    const trainee = await loginAs(app, org.trainee);
    const MB = 1024 * 1024;
    for (let n = 0; n < 10; n += 1) await startUpload(trainee, { kind: 'file', name: `part${n}.zip`, size: 50 * MB, mimeType: 'application/zip' }).expect(201);
    const over = await startUpload(trainee, { kind: 'file', name: 'more.zip', size: 1, mimeType: 'application/zip' }).expect(429);
    expect(over.body.error.code).toBe('UPLOAD_LIMIT');
  });

  test('an uploaded HTML file is always sent as a download of plain bytes, never as a page', async () => {
    const trainee = await loginAs(app, org.trainee);
    const html = Buffer.from('<script>alert(document.cookie)</script>');
    const file = await uploadFile(app, trainee, { kind: 'file', name: 'page.html', bytes: html, mimeType: 'text/html' });
    const { body } = await trainee.get(`/api/files/${file.id}/url`).expect(200);
    const served = await request(app).get(pathOf(body.url)).expect(200);
    expect(served.headers['content-type']).toMatch(/^application\/octet-stream/);
    expect(served.headers['content-disposition']).toMatch(/^attachment/);
  });

  test('another user cannot get a link to a private hand-in file', async () => {
    const trainee = await loginAs(app, org.trainee);
    const file = await uploadFile(app, trainee, { kind: 'file', name: 'mine.pdf' });
    const other = await loginAs(app, org.otherTrainee);
    await other.get(`/api/files/${file.id}/url`).expect(404);
    await (await loginAs(app, org.otherTrainer)).get(`/api/files/${file.id}/url`).expect(404);
    await request(app).get(`/api/files/${file.id}/url`).expect(401);
  });
});

describe('H-1: only an admin removes a mandatory or admin-assigned course from a path', () => {
  test('the trainer’s publish without the admin’s course is refused; nothing is deleted; the admin may remove it', async () => {
    const trainer = await loginAs(app, org.trainer);
    const course = await makePublishedCourse(trainer, { title: 'Security Awareness' });
    const own = await makePublishedCourse(trainer, { title: 'Git Basics' });
    const admin = await loginAs(app, org.admin);
    await admin.post(`/api/users/${id(org.trainee)}/enrollments`).send({ courseId: course.courseId }).expect(201);
    await trainer.post(`/api/users/${id(org.trainee)}/enrollments`).send({ courseId: own.courseId }).expect(201);
    const url = `/api/users/${id(org.trainee)}/learning-path`;
    const draftWithout = async (agent, removedCourseId) => {
      const { body: view } = await agent.get(url).expect(200);
      const entries = view.entries
        .filter((entry) => entry.courseId !== removedCourseId)
        .map((entry) => ({ id: entry.id, courseId: entry.courseId, priority: entry.priority, startDate: entry.startDate, dueDate: entry.dueDate, instructions: entry.instructions, unlock: entry.unlock, prerequisiteCourseIds: entry.prerequisiteCourseIds }));
      await agent.put(`${url}/draft`).send({ name: view.path.name, description: view.path.description, goals: view.path.goals, entries }).expect(200);
    };

    await draftWithout(trainer, course.courseId);
    const refused = await trainer.post(`${url}/publish`).expect(403);
    expect(refused.body.error.code).toBe('ASSIGNMENT_PROTECTED');
    expect(await Enrollment.exists({ userId: org.trainee._id, courseId: course.courseId })).toBeTruthy();

    // The trainer may still remove a course that the trainer assigned.
    await trainer.delete(`${url}/draft`).expect(200);
    await draftWithout(trainer, own.courseId);
    await trainer.post(`${url}/publish`).expect(200);
    expect(await Enrollment.exists({ userId: org.trainee._id, courseId: own.courseId })).toBeNull();

    // The admin may remove the admin's course.
    await draftWithout(admin, course.courseId);
    await admin.post(`${url}/publish`).expect(200);
    expect(await Enrollment.exists({ userId: org.trainee._id, courseId: course.courseId })).toBeNull();
  });
});

describe('H-2: a failed quiz does not show which answers were right', () => {
  test('only the score; the try keeps the course version', async () => {
    const trainer = await loginAs(app, org.trainer);
    const lab = await L.makeLab(app, trainer);
    await (await loginAs(app, org.manager)).post(`/api/users/${id(org.trainee)}/enrollments`).send({ courseId: lab.courseId }).expect(201);
    const trainee = await loginAs(app, org.trainee);
    await L.finishLesson(trainee, org.trainee, lab);
    await L.finishVideo(trainee, org.trainee, lab);
    const answers = await L.quizAnswers(trainee, lab, { right: false });
    const { body } = await L.complete(trainee, lab.quizId, { answers }).expect(200);
    expect(body).toMatchObject({ passed: false, score: 0, results: null });
    expect(JSON.stringify(body)).not.toMatch(/"correct"/);
    const course = await Course.findById(lab.courseId).lean();
    expect(course).toMatchObject({ version: 1, lastPublishedById: org.trainer._id });
    expect((await QuizAttempt.findOne({ userId: org.trainee._id }).lean()).courseVersion).toBe(1);
  });
});

describe('L-4, L-5, L-6: assignments and groups follow the current team', () => {
  test('a manager cannot assign a course or a trainer to a deactivated trainee', async () => {
    const trainer = await loginAs(app, org.trainer);
    const course = await makePublishedCourse(trainer, { title: 'Git Basics' });
    await User.updateOne({ _id: org.trainee._id }, { $set: { status: 'deactivated' } });
    const manager = await loginAs(app, org.manager);
    const assign = await manager.post(`/api/users/${id(org.trainee)}/enrollments`).send({ courseId: course.courseId });
    expect([403, 404]).toContain(assign.status);
    expect(await Enrollment.exists({ userId: org.trainee._id })).toBeNull();
    await manager.patch(`/api/users/${id(org.trainee)}/trainer`).send({ trainerId: id(org.otherTrainer) }).expect(403);
  });

  test('a trainee who moved to another trainer no longer shows in the old trainer’s group', async () => {
    const trainer = await loginAs(app, org.trainer);
    const { body: group } = await trainer.post('/api/groups').send({ name: 'Backend cohort', description: '', memberIds: [id(org.trainee)] }).expect(201);
    const before = await trainer.get(`/api/groups/${group.group?.id ?? group.id}`).expect(200);
    expect(before.body.members.map((member) => member.id)).toEqual([id(org.trainee)]);
    await (await loginAs(app, org.manager)).patch(`/api/users/${id(org.trainee)}/trainer`).send({ trainerId: id(org.otherTrainer) }).expect(200);
    const after = await trainer.get(`/api/groups/${group.group?.id ?? group.id}`).expect(200);
    expect(after.body.members).toEqual([]);
    expect(JSON.stringify(after.body)).not.toContain(org.trainee.name);
    expect(await Group.exists({ memberIds: org.trainee._id })).toBeTruthy(); // the membership row itself is kept
  });

  test('another trainer’s draft course is not shown in the course assignment list', async () => {
    const owner = await loginAs(app, org.trainer);
    const { body } = await owner.post(BASE).send(courseBody({ title: 'Secret Draft' })).expect(201);
    const draftId = body.course?.id;
    expect(draftId).toBeTruthy();
    const other = await loginAs(app, org.otherTrainer);
    const res = await other.get(`/api/courses/${draftId}/assignments`).expect(404);
    expect(JSON.stringify(res.body)).not.toContain('Secret Draft');
    await owner.get(`/api/courses/${draftId}/assignments`).expect(200);
  });
});

describe('Path size: assignments cannot push a path past 60 courses', () => {
  test('409 PATH_FULL, and no enrollment is made', async () => {
    const trainer = await loginAs(app, org.trainer);
    const course = await makePublishedCourse(trainer, { title: 'One More' });
    const filler = Array.from({ length: 60 }, () => ({ courseId: new mongoose.Types.ObjectId(), unlock: 'sequential' }));
    await LearningPath.collection.insertOne({ traineeId: org.trainee._id, name: 'Full', description: '', goals: '', entries: filler, draft: null, __v: 0 });
    const res = await trainer.post(`/api/users/${id(org.trainee)}/enrollments`).send({ courseId: course.courseId }).expect(409);
    expect(res.body.error.code).toBe('PATH_FULL');
    expect(await Enrollment.exists({ userId: org.trainee._id, courseId: course.courseId })).toBeNull();
  });
});

describe('Injection, mass assignment and object ids (regression)', () => {
  test('query operators in a login body are refused, not run', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: { $ne: null }, password: { $ne: null } });
    expect(res.status).toBe(422);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  test('a user cannot change their own role or password hash through the admin route or any extra field', async () => {
    const trainee = await loginAs(app, org.trainee);
    await trainee.patch(`/api/admin/users/${id(org.trainee)}`).send({ role: 'admin' }).expect(403);
    const admin = await loginAs(app, org.admin);
    const body = { name: 'Rahul Mehta', jobTitle: 'Tester', employeeId: org.trainee.employeeId, role: 'employee', departmentId: id(org.department), managerId: id(org.manager), trainerId: id(org.trainer) };
    const res = await admin.patch(`/api/admin/users/${id(org.trainee)}`).send({ ...body, passwordHash: 'x', status: 'active' }).expect(422);
    expect(res.body.error.message).toMatch(/Unknown field/);
    expect((await User.findById(org.trainee._id)).role).toBe('employee');
  });

  test('a badly formed id is a 404, never a server error', async () => {
    const admin = await loginAs(app, org.admin);
    for (const path of ['/api/users/abc/profile', '/api/files/abc/url', '/api/submissions/abc', `/api/users/${'f'.repeat(24)}/profile`, '/api/groups/%7B%24ne%3Anull%7D']) {
      const res = await admin.get(path);
      expect(res.status).toBe(404);
    }
  });

  test('cross-user reads answer 404 with no data', async () => {
    const trainee = await loginAs(app, org.trainee);
    const res = await trainee.get(`/api/users/${id(org.otherTrainee)}/profile`).expect(404);
    expect(JSON.stringify(res.body)).not.toContain(org.otherTrainee.name);
    const manager = await loginAs(app, org.manager);
    await manager.get(`/api/users/${id(org.otherTrainee)}/profile`).expect(404);
    await manager.get(`/api/users/${id(org.otherTrainee)}/trainer-history`).expect(404);
  });
});

describe('Integrity check (read-only)', () => {
  test('a clean organisation has no errors; broken links and a trainer mismatch are found', async () => {
    const clean = await checkIntegrity();
    expect(clean.problems.filter((problem) => problem.level === 'error')).toEqual([]);

    await User.collection.updateOne({ _id: org.trainee._id }, { $set: { managerId: new mongoose.Types.ObjectId() } });
    await User.collection.updateOne({ _id: org.otherTrainee._id }, { $set: { trainerId: org.trainer._id } });
    const usersBefore = await User.countDocuments();
    const { problems } = await checkIntegrity();
    const rules = problems.map((problem) => `${problem.collection}: ${problem.rule}`);
    expect(rules).toContain('User: managerId points to a User that does not exist');
    expect(rules).toContain('User: trainerId and the current TrainerAssignment row do not match');
    expect(await User.countDocuments()).toBe(usersBefore); // nothing changed
  });
});

describe('H-3: the demo seed does not reset a remote database by accident', () => {
  test('local resets are allowed; a remote one needs the database name', () => {
    expect(() => requireResetConfirmation({ host: 'localhost:27017', name: 'skillforge' })).not.toThrow();
    expect(() => requireResetConfirmation({ host: 'cluster0-shard-00-01.abcde.mongodb.net', name: 'skillforge' })).toThrow('--confirm-database=skillforge');
    expect(() => requireResetConfirmation({ host: 'cluster0.abcde.mongodb.net', name: 'skillforge', confirm: 'skillforge-dev' })).toThrow();
    expect(() => requireResetConfirmation({ host: 'cluster0.abcde.mongodb.net', name: 'skillforge-dev', confirm: 'skillforge-dev' })).not.toThrow();
  });
});

describe('Unauthenticated access (regression)', () => {
  test('every protected area answers 401 without a session', async () => {
    const paths = [
      '/api/auth/me',
      '/api/admin/users',
      '/api/admin/audit-logs',
      '/api/users?role=trainer',
      `/api/users/${id(org.trainee)}/profile`,
      '/api/manage/courses',
      '/api/courses',
      '/api/assignments',
      '/api/submissions',
      '/api/supervision',
      '/api/reports',
      '/api/notifications',
      '/api/groups',
      '/api/resources',
      '/api/invites',
      '/api/workspace/overview',
    ];
    for (const path of paths) {
      const res = await request(app).get(path);
      expect([path, res.status]).toEqual([path, 401]);
    }
  });
});
