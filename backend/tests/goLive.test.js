/**
 * The second hardening pass, before the first deployment (2026-12-16): guessable passwords, who sees
 * an invite link, email limits, shared office addresses, the demo accounts, uptime monitors, and the
 * full life of an account in production mode (invite → email → account → log in → log out).
 */

const request = require('supertest');
const { createApp } = require('../src/app');
const { env } = require('../src/config/env');
const { User, Session, Invitation, Enrollment, PasswordReset } = require('../src/models');
const { weakPasswordProblem } = require('../src/utils/password');
const { refuseDemoAccounts } = require('../src/services/productionCheck.service');
const progress = require('../src/services/progress.service');
const { createAdmin } = require('../scripts/create-admin');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, makeUser, makeDepartment, loginAs, outbox, lastEmailTo, tokenInEmail, waitFor, PASSWORD } = require('./helpers/factories');
const L = require('./helpers/learning');

let app;
let org;
const GOOD = 'Orchid-4821-river';

beforeAll(startTestDb);
beforeEach(async () => {
  await clearTestDb();
  outbox.length = 0;
  app = createApp();
  org = await makeOrg();
});
afterAll(stopTestDb);

const id = (doc) => String(doc._id ?? doc.id);
const invite = (extra = {}) => ({ name: 'New Person', email: 'newperson@test.dev', role: 'employee', departmentId: id(org.department), jobTitle: 'Analyst', managerId: id(org.manager), trainerId: null, ...extra });
const acceptBody = (password) => ({ password, confirmPassword: password, acceptTerms: true });
const tokenFor = (email, path = 'invite') => tokenInEmail(lastEmailTo(email), path);

describe('guessable passwords', () => {
  test('common words with digits or look-alike letters are refused; ordinary passwords pass', () => {
    for (const weak of ['Password123', 'P@ssw0rd!1', 'passw0rd2026', 'Welcome123', 'Admin@123', 'qwerty12345', '12345678a', 'aaaaaaa1', '1q2w3e4r', 'SkillForge2026!', 'abcd1234']) {
      expect([weak, weakPasswordProblem(weak)]).toEqual([weak, expect.stringContaining('too easy')]);
    }
    for (const fine of [GOOD, 'NewPass123', 'blue-Tram-77-kettle', 'x7Kp2mQ9vL']) expect([fine, weakPasswordProblem(fine)]).toEqual([fine, null]);
    expect(weakPasswordProblem('newperson-77-x', { email: 'newperson@test.dev' })).toContain('email address');
  });

  test('accepting an invite: refused on the password field, the link still works afterwards', async () => {
    const admin = await loginAs(app, org.admin);
    await admin.post('/api/invites').send(invite()).expect(201);
    const token = tokenFor('newperson@test.dev');
    for (const password of ['Password123', 'newperson-77-x']) {
      const res = await request(app).post(`/api/invites/${token}/accept`).send(acceptBody(password)).expect(422);
      expect(res.body.error).toMatchObject({ code: 'VALIDATION_ERROR', field: 'password' });
    }
    expect(await User.exists({ email: 'newperson@test.dev' })).toBeNull();
    await request(app).post(`/api/invites/${token}/accept`).send(acceptBody(GOOD)).expect(201);
  });

  test('password change, reset and create-admin refuse them too; an old password still logs in', async () => {
    const agent = await loginAs(app, org.trainee, PASSWORD);
    const change = await agent.post('/api/auth/password/change').send({ currentPassword: PASSWORD, newPassword: 'Welcome2026', confirmPassword: 'Welcome2026' }).expect(422);
    expect(change.body.error.field).toBe('newPassword');

    await request(app).post('/api/auth/password/forgot').send({ email: org.trainee.email }).expect(202);
    await waitFor(() => lastEmailTo(org.trainee.email));
    const token = tokenFor(org.trainee.email, 'reset-password');
    const local = org.trainee.email.split('@')[0];
    const reset = await request(app).post('/api/auth/password/reset').send({ token, password: `${local}-Xy77`, confirmPassword: `${local}-Xy77` }).expect(422);
    expect(reset.body.error.field).toBe('password');
    // The refused try did not use up the link.
    expect((await PasswordReset.findOne({ userId: org.trainee._id })).usedAt).toBeNull();
    await request(app).post('/api/auth/password/reset').send({ token, password: GOOD, confirmPassword: GOOD }).expect(204);

    await expect(createAdmin({ name: 'Boss', email: 'boss@test.dev', password: 'Admin12345', departmentName: 'HQ', jobTitle: 'Lead' })).rejects.toThrow('too easy');
  });
});

describe('M-8: only an admin sees an invite link', () => {
  test('a manager gets no link from create, bulk or resend; the new person gets it by email', async () => {
    const manager = await loginAs(app, org.manager);
    const { body: one } = await manager.post('/api/invites').send(invite()).expect(201);
    const { email, jobTitle, role, departmentId, managerId } = invite();
    const { body: many } = await manager.post('/api/invites/bulk').send({ people: [{ name: 'Second One', email: 'second@test.dev' }], jobTitle, role, departmentId, managerId, trainerId: null }).expect(201);
    const { body: again } = await manager.post(`/api/invites/${one.id}/resend`).expect(200);
    const token = tokenFor(email);
    expect(token).toHaveLength(43);
    for (const answer of [one, many, again]) {
      expect(JSON.stringify(answer)).not.toMatch(/\/invite\//);
      expect(JSON.stringify(answer)).not.toContain(token);
    }

    const admin = await loginAs(app, org.admin);
    const { body: byAdmin } = await admin.post(`/api/invites/${one.id}/resend`).expect(200);
    expect(byAdmin.invitePath).toBe(`/invite/${tokenFor(email)}`);
  });
});

describe('email limits (Brevo sends 300 a day)', () => {
  test('one invite is resent at most 5 times an hour', async () => {
    const admin = await loginAs(app, org.admin);
    const { body } = await admin.post('/api/invites').send(invite()).expect(201);
    for (let n = 0; n < 5; n += 1) await admin.post(`/api/invites/${body.id}/resend`).expect(200);
    await admin.post(`/api/invites/${body.id}/resend`).expect(429);
    expect(outbox.filter((message) => message.to.email === body.email)).toHaveLength(6);
  });

  test('one person makes at most 60 invites an hour; another admin is not affected', async () => {
    const admin = await loginAs(app, org.admin);
    for (let n = 0; n < 60; n += 1) await admin.post('/api/invites').send({}).expect(422);
    await admin.post('/api/invites').send(invite()).expect(429);
    const second = await loginAs(app, await makeUser({ role: 'admin' }));
    await second.post('/api/invites').send(invite()).expect(201);
  });

  test('5 reset links an hour for one email, with the same answers for an unknown email', async () => {
    const statuses = async (email) => {
      const seen = [];
      const fresh = createApp();
      for (let n = 0; n < 6; n += 1) seen.push((await request(fresh).post('/api/auth/password/forgot').send({ email })).status);
      return seen;
    };
    const known = await statuses(org.trainee.email);
    expect(known).toEqual([202, 202, 202, 202, 202, 429]);
    expect(await statuses('nobody@test.dev')).toEqual(known);
  });
});

describe('one office, one IP address', () => {
  test('60 people log in and 25 people join from the same address', async () => {
    const people = [];
    for (let n = 0; n < 12; n += 1) people.push(await makeUser({ role: 'admin' }));
    // 12 people, 5 logins each: 60 correct logins.
    for (let round = 0; round < 5; round += 1) for (const person of people) await request(app).post('/api/auth/login').send({ email: person.email, password: PASSWORD }).expect(200);

    const admin = await loginAs(app, org.admin);
    for (let n = 0; n < 25; n += 1) {
      await admin.post('/api/invites').send(invite({ email: `joiner${n}@test.dev` })).expect(201);
      const token = tokenFor(`joiner${n}@test.dev`);
      await request(app).get(`/api/invites/${token}`).expect(200);
      await request(app).post(`/api/invites/${token}/accept`).send(acceptBody(GOOD)).expect(201);
    }
  });

  test('guessing is still stopped: 50 wrong logins over many emails, 20 wrong invite tries', async () => {
    for (let n = 0; n < 50; n += 1) await request(app).post('/api/auth/login').send({ email: `guess${n}@test.dev`, password: 'Guess1234' }).expect(401);
    await request(app).post('/api/auth/login').send({ email: 'guess99@test.dev', password: 'Guess1234' }).expect(429);
    for (let n = 0; n < 20; n += 1) await request(app).post(`/api/invites/${'a'.repeat(43)}/accept`).send(acceptBody(GOOD)).expect(404);
    await request(app).post(`/api/invites/${'a'.repeat(43)}/accept`).send(acceptBody(GOOD)).expect(429);
  });
});

describe('demo accounts never go live', () => {
  test('a demo account with a random password (not in the code) may be live', async () => {
    await makeUser({ role: 'admin', email: 'admin@skillforge.dev', password: 'xQ7m-Kp4r-Tz9w-Hb3n' });
    await expect(refuseDemoAccounts({ isProduction: true })).resolves.toBeUndefined();
  });

  test('a production server refuses a database with an active demo account that uses the public password', async () => {
    await expect(refuseDemoAccounts({ isProduction: true })).resolves.toBeUndefined();
    const demo = await makeUser({ role: 'admin', email: 'admin@skillforge.dev' });
    await expect(refuseDemoAccounts({ isProduction: true })).rejects.toThrow('1 active demo account');
    await expect(refuseDemoAccounts({ isProduction: false })).resolves.toBeUndefined();
    await User.updateOne({ _id: demo._id }, { $set: { status: 'deactivated' } });
    await expect(refuseDemoAccounts({ isProduction: true })).resolves.toBeUndefined();
  });
});

describe('M-9: the recheck after a publish', () => {
  test('one enrollment that fails does not stop the others', async () => {
    const trainer = await loginAs(app, org.trainer);
    const lab = await L.makeLab(app, trainer);
    const people = [org.trainee];
    for (let n = 0; n < 6; n += 1) people.push(await makeUser({ role: 'employee', managerId: org.manager._id, trainerId: org.trainer._id }));
    await Enrollment.deleteMany({ courseId: lab.courseId });
    await Enrollment.insertMany(people.map((person) => ({ userId: person._id, courseId: lab.courseId, source: 'trainer', assignedById: org.trainer._id, assignedAt: new Date(), completedLessonCount: 3 })));
    // Saving one person's row fails.
    const save = Enrollment.prototype.save;
    const spy = jest.spyOn(Enrollment.prototype, 'save').mockImplementation(function saveRow(...args) {
      return String(this.userId) === String(people[2]._id) ? Promise.reject(new Error('disk full')) : save.apply(this, args);
    });
    const result = await progress.recheckCourse(lab.courseId);
    spy.mockRestore();
    expect(result).toEqual({ checked: 7, failed: 1 });
    const counts = (await Enrollment.find({ courseId: lab.courseId }).lean()).map((row) => row.completedLessonCount);
    expect(counts.filter((count) => count === 0)).toHaveLength(6);
  });
});

describe('production mode', () => {
  const SECRET = 's'.repeat(64);
  const ORIGIN = 'https://skillforge.pages.dev';
  const live = () => createApp({ config: { ...env, isProduction: true, PROXY_SECRET: SECRET, APP_ORIGIN: ORIGIN } });
  // What the Cloudflare Pages Function adds to a browser's request.
  const viaProxy = (call, cookie) => {
    call.set('X-Proxy-Secret', SECRET).set('Origin', ORIGIN).set('X-SF-Client-IP', '203.0.113.9');
    return cookie ? call.set('Cookie', cookie) : call;
  };
  const sessionCookie = (res) => res.headers['set-cookie']?.find((line) => line.startsWith('__Host-sf_session='));

  test('the whole life of an account: invite, email, account, log in, log out', async () => {
    const site = live();
    const adminLogin = await viaProxy(request(site).post('/api/auth/login')).send({ email: org.admin.email, password: PASSWORD }).expect(200);
    const adminCookie = sessionCookie(adminLogin).split(';')[0];
    await viaProxy(request(site).post('/api/invites'), adminCookie).send(invite()).expect(201);

    // The person opens the link in the email and chooses a password.
    const token = tokenFor('newperson@test.dev');
    await viaProxy(request(site).get(`/api/invites/${token}`)).expect(200);
    await viaProxy(request(site).post(`/api/invites/${token}/accept`)).send(acceptBody(GOOD)).expect(201);

    // Log in: a secure cookie that scripts cannot read, and answers that nobody may keep.
    const login = await viaProxy(request(site).post('/api/auth/login')).send({ email: 'newperson@test.dev', password: GOOD }).expect(200);
    const line = sessionCookie(login);
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) expect(line).toContain(part);
    expect(line).not.toContain('Domain');
    expect(login.headers['cache-control']).toBe('no-store');
    expect(JSON.stringify(login.body)).not.toMatch(/password|hash|token/i);
    const cookie = line.split(';')[0];
    await viaProxy(request(site).get('/api/auth/me'), cookie).expect(200);

    // The database keeps hashes, never the password, the session token or the invite token.
    const stored = JSON.stringify([
      await User.findOne({ email: 'newperson@test.dev' }).select('+passwordHash').lean(),
      await Session.find().lean(),
      await Invitation.find().lean(),
    ]);
    for (const secret of [GOOD, cookie.split('=')[1], token]) expect(stored).not.toContain(secret);

    // Log out: the cookie is dead on the server, not only in the browser.
    await viaProxy(request(site).post('/api/auth/logout'), cookie).expect(204);
    await viaProxy(request(site).get('/api/auth/me'), cookie).expect(401);
    await viaProxy(request(site).get('/api/auth/me'), adminCookie).expect(200);
  });

  test('nobody can sign up without an invite', async () => {
    const site = live();
    for (const path of ['/api/auth/register', '/api/auth/signup', '/api/users']) {
      const res = await viaProxy(request(site).post(path)).send({ name: 'X', email: 'x@evil.test', password: GOOD, role: 'admin' });
      expect([401, 404]).toContain(res.status);
    }
    expect(await User.exists({ email: 'x@evil.test' })).toBeNull();
  });

  test('an uptime monitor may send GET or HEAD to the health check, and nothing else', async () => {
    const site = live();
    await request(site).get('/api/health').expect(200);
    await request(site).head('/api/health').expect(200);
    await request(site).head('/api/auth/me').expect(403);
  });
});
