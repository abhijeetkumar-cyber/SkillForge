/**
 * Phase 2: login, sessions, logout, password change, forgot and reset.
 */

const request = require('supertest');
const { createApp } = require('../src/app');
const { env } = require('../src/config/env');
const { Session, PasswordReset, AuditLog, User } = require('../src/models');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { PASSWORD, makeUser, loginAs, waitFor, outbox, lastEmailTo, tokenInEmail } = require('./helpers/factories');

let app;
beforeAll(async () => {
  await startTestDb();
});
beforeEach(async () => {
  await clearTestDb();
  outbox.length = 0;
  // A new app for each test: fresh rate-limit counters.
  app = createApp();
});
afterAll(stopTestDb);

const cookieOf = (response) => (response.headers['set-cookie'] ?? []).find((cookie) => cookie.startsWith('sf_session='));

describe('POST /api/auth/login', () => {
  test('sets an httpOnly session cookie and returns the user without any secret', async () => {
    const user = await makeUser({ role: 'manager', email: 'vikram@test.dev' });
    const response = await request(app).post('/api/auth/login').send({ email: '  VIKRAM@test.dev ', password: PASSWORD }).expect(200);

    expect(response.body.user).toMatchObject({ id: String(user._id), email: 'vikram@test.dev', role: 'manager', status: 'active', avatarUrl: null });
    expect(response.body.token).toBeUndefined();
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|\$2[aby]\$/);

    const cookie = cookieOf(response);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//);

    // Only the HASH of the cookie's token is stored.
    const token = cookie.split(';')[0].split('=')[1];
    const session = await Session.findOne({ userId: user._id });
    expect(session.tokenHash).not.toBe(token);
    expect(session.tokenHash).toHaveLength(64);
    expect((await User.findById(user._id)).lastLoginAt).toBeInstanceOf(Date);
  });

  test('wrong password and unknown email give the same 401, and are audited', async () => {
    await makeUser({ email: 'priya@test.dev' });
    const wrong = await request(app).post('/api/auth/login').send({ email: 'priya@test.dev', password: 'Nope12345' }).expect(401);
    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@test.dev', password: 'Nope12345' }).expect(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.body.error).toMatchObject({ code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' });
    expect(cookieOf(wrong)).toBeUndefined();
    expect(await AuditLog.countDocuments({ action: 'auth.login.failed' })).toBe(2);
    // The audit row never holds the password that was tried.
    expect(JSON.stringify(await AuditLog.find().lean())).not.toContain('Nope12345');
  });

  test('a deactivated account gets 403 ACCOUNT_DEACTIVATED (only with the right password)', async () => {
    await makeUser({ email: 'gone@test.dev', status: 'deactivated' });
    const response = await request(app).post('/api/auth/login').send({ email: 'gone@test.dev', password: PASSWORD }).expect(403);
    expect(response.body.error.code).toBe('ACCOUNT_DEACTIVATED');
    await request(app).post('/api/auth/login').send({ email: 'gone@test.dev', password: 'Wrong1234' }).expect(401);
  });

  test('refuses NoSQL injection, unknown fields and empty bodies with 422', async () => {
    await makeUser({ email: 'priya@test.dev' });
    const injection = await request(app).post('/api/auth/login').send({ email: { $ne: null }, password: { $ne: null } }).expect(422);
    expect(injection.body.error.code).toBe('VALIDATION_ERROR');
    const extra = await request(app).post('/api/auth/login').send({ email: 'priya@test.dev', password: PASSWORD, role: 'admin' }).expect(422);
    expect(extra.body.error).toMatchObject({ field: 'role', message: 'Unknown field: role.' });
    const empty = await request(app).post('/api/auth/login').send({}).expect(422);
    expect(empty.body.error.field).toBe('email');
  });

  test('rate limit: the 11th attempt for one email within 15 minutes gets 429', async () => {
    await makeUser({ email: 'target@test.dev' });
    for (let i = 0; i < 10; i += 1) {
      await request(app).post('/api/auth/login').send({ email: 'target@test.dev', password: 'Guess1234' }).expect(401);
    }
    const blocked = await request(app).post('/api/auth/login').send({ email: 'target@test.dev', password: PASSWORD }).expect(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    // Another email from the same place is still allowed.
    await request(app).post('/api/auth/login').send({ email: 'other@test.dev', password: 'Guess1234' }).expect(401);
  });
});

describe('GET /api/auth/me and sessions', () => {
  test('returns the user of the cookie; 401 without one', async () => {
    const user = await makeUser({ role: 'trainer' });
    const agent = await loginAs(app, user);
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body).toMatchObject({ id: String(user._id), role: 'trainer' });

    const anonymous = await request(app).get('/api/auth/me').expect(401);
    expect(anonymous.body.error).toMatchObject({ code: 'UNAUTHENTICATED', message: 'Your session has ended. Log in again.' });
  });

  test('a made-up cookie gets 401 and is cleared', async () => {
    const response = await request(app).get('/api/auth/me').set('Cookie', `sf_session=${'a'.repeat(43)}`).expect(401);
    expect(cookieOf(response)).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  test('an expired session (sliding or absolute) stops working and is deleted', async () => {
    const user = await makeUser();
    const agent = await loginAs(app, user);
    await Session.updateOne({ userId: user._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    await agent.get('/api/auth/me').expect(401);
    expect(await Session.countDocuments()).toBe(0);

    const again = await loginAs(app, user);
    await Session.updateOne({ userId: user._id }, { $set: { absoluteExpiresAt: new Date(Date.now() - 1000) } });
    await again.get('/api/auth/me').expect(401);
  });

  test('the sliding expiry moves forward on use, but never past the absolute limit', async () => {
    const user = await makeUser();
    const agent = await loginAs(app, user);
    const absolute = new Date(Date.now() + 2 * 86_400_000);
    await Session.updateOne(
      { userId: user._id },
      { $set: { lastSeenAt: new Date(Date.now() - 60 * 60_000), expiresAt: new Date(Date.now() + 60_000), absoluteExpiresAt: absolute } },
    );
    await agent.get('/api/auth/me').expect(200);
    const session = await Session.findOne({ userId: user._id });
    expect(session.expiresAt.getTime()).toBe(absolute.getTime());
  });

  test('deactivating a user ends their session at once', async () => {
    const user = await makeUser();
    const agent = await loginAs(app, user);
    await User.updateOne({ _id: user._id }, { $set: { status: 'deactivated' } });
    await agent.get('/api/auth/me').expect(401);
  });
});

describe('POST /api/auth/logout', () => {
  test('deletes the session on the server and clears the cookie', async () => {
    const user = await makeUser();
    const agent = await loginAs(app, user);
    const response = await agent.post('/api/auth/logout').expect(204);
    expect(cookieOf(response)).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(await Session.countDocuments()).toBe(0);
    await agent.get('/api/auth/me').expect(401);
  });

  test('works without a session too', async () => {
    await request(app).post('/api/auth/logout').expect(204);
  });

  test('CSRF: another website cannot log you out', async () => {
    const user = await makeUser();
    const agent = await loginAs(app, user);
    await agent.post('/api/auth/logout').set('Origin', 'https://evil.example').expect(403);
    await agent.get('/api/auth/me').expect(200);
  });
});

describe('POST /api/auth/password/change', () => {
  test('needs the current password; ends the OTHER sessions, keeps this one', async () => {
    const user = await makeUser();
    const laptop = await loginAs(app, user);
    const phone = await loginAs(app, user);

    const wrong = await laptop
      .post('/api/auth/password/change')
      .send({ currentPassword: 'Wrong1234', newPassword: 'NewPass123', confirmPassword: 'NewPass123' })
      .expect(422);
    expect(wrong.body.error.field).toBe('currentPassword');

    await laptop.post('/api/auth/password/change').send({ currentPassword: PASSWORD, newPassword: 'NewPass123', confirmPassword: 'NewPass123' }).expect(204);
    await laptop.get('/api/auth/me').expect(200);
    await phone.get('/api/auth/me').expect(401);

    await request(app).post('/api/auth/login').send({ email: user.email, password: PASSWORD }).expect(401);
    await request(app).post('/api/auth/login').send({ email: user.email, password: 'NewPass123' }).expect(200);
  });

  test('checks the new password rule and the confirmation', async () => {
    const agent = await loginAs(app, await makeUser());
    const weak = await agent.post('/api/auth/password/change').send({ currentPassword: PASSWORD, newPassword: 'short', confirmPassword: 'short' }).expect(422);
    expect(weak.body.error).toMatchObject({ field: 'newPassword', message: 'Use at least 8 characters.' });
    const mismatch = await agent
      .post('/api/auth/password/change')
      .send({ currentPassword: PASSWORD, newPassword: 'NewPass123', confirmPassword: 'NewPass124' })
      .expect(422);
    expect(mismatch.body.error.field).toBe('confirmPassword');
  });
});

describe('forgot and reset password', () => {
  test('forgot: the same 202 answer for known and unknown emails; only a real account gets an email', async () => {
    const user = await makeUser({ email: 'meera@test.dev' });
    const known = await request(app).post('/api/auth/password/forgot').send({ email: 'meera@test.dev' }).expect(202);
    const unknown = await request(app).post('/api/auth/password/forgot').send({ email: 'nobody@test.dev' }).expect(202);
    expect(known.body).toEqual(unknown.body);

    const email = await waitFor(() => lastEmailTo('meera@test.dev'));
    expect(email.subject).toBe('Reset your SkillForge password');
    expect(email.text).toContain(`${env.APP_ORIGIN}/reset-password/`);
    expect(lastEmailTo('nobody@test.dev')).toBeUndefined();
    // Only the hash is stored.
    const token = tokenInEmail(email, 'reset-password');
    expect(await PasswordReset.exists({ userId: user._id, tokenHash: token })).toBeNull();
  });

  test('reset: works once, changes the password, and ends every session', async () => {
    const user = await makeUser({ email: 'karan@test.dev' });
    const oldSession = await loginAs(app, user);
    await request(app).post('/api/auth/password/forgot').send({ email: 'karan@test.dev' }).expect(202);
    const token = tokenInEmail(await waitFor(() => lastEmailTo('karan@test.dev')), 'reset-password');

    await request(app).post('/api/auth/password/reset').send({ token, password: 'Fresh1234', confirmPassword: 'Fresh1234' }).expect(204);
    await oldSession.get('/api/auth/me').expect(401);
    await request(app).post('/api/auth/login').send({ email: 'karan@test.dev', password: 'Fresh1234' }).expect(200);

    const second = await request(app).post('/api/auth/password/reset').send({ token, password: 'Other1234', confirmPassword: 'Other1234' }).expect(400);
    expect(second.body.error.code).toBe('RESET_LINK_INVALID');
  });

  test('reset: an expired, made-up or replaced link is refused; a new request replaces the old link', async () => {
    await makeUser({ email: 'sneha@test.dev' });
    await request(app).post('/api/auth/password/forgot').send({ email: 'sneha@test.dev' }).expect(202);
    const first = tokenInEmail(await waitFor(() => lastEmailTo('sneha@test.dev')), 'reset-password');
    outbox.length = 0;
    await request(app).post('/api/auth/password/forgot').send({ email: 'sneha@test.dev' }).expect(202);
    const second = tokenInEmail(await waitFor(() => lastEmailTo('sneha@test.dev')), 'reset-password');

    const body = (token) => ({ token, password: 'Fresh1234', confirmPassword: 'Fresh1234' });
    await request(app).post('/api/auth/password/reset').send(body(first)).expect(400);
    await request(app).post('/api/auth/password/reset').send(body('x'.repeat(43))).expect(400);
    await request(app).post('/api/auth/password/reset').send(body('short')).expect(400);

    await PasswordReset.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    await request(app).post('/api/auth/password/reset').send(body(second)).expect(400);
  });
});
