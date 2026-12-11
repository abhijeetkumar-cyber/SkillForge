// The mock "departments" table, to add the department name to an invite.
import { departments } from '@/data/departments';
// The mock "invites" table: one row for each invite an admin sent. saveInvites() stores it.
import { invites, saveInvites } from '@/data/invites';
// The mock "users" table: login looks people up here, and accepting an invite adds a row.
import { nextEmployeeId, saveUsers, users } from '@/data/users';
// wait(ms) returns a Promise that resolves after ms milliseconds (fake network time).
import { wait } from '@/lib/wait';
// The error class that every service throws, shaped like an API error answer.
import { ApiError } from '@/services/apiError';
// createMockToken makes a session token. requireRequestUser checks the stored token.
import { createMockToken, requireRequestUser } from '@/services/mockSession';

// Fake network time for login and invite requests, in milliseconds.
// Long enough to see the loading state of the forms.
const LATENCY_MS = 800;
// Fake network time for the quick "who is logged in?" check when the app starts.
const SESSION_CHECK_LATENCY_MS = 300;

/** Remove the password before a user object leaves the "server". */
// The parameter destructures the user: "password" goes into _password (not used),
// and "...publicFields" collects every other field into a new object.
// The leading underscore tells the linter that the variable is not used on purpose.
function toPublicUser({ password: _password, ...publicFields }) {
  // Return the user without the password. In Phase 2 Prisma "omit" or "select" does this,
  // and the database stores only a bcrypt hash, never the password itself.
  return publicFields;
}

/**
 * The invite as the API sends it: no token, no internal ids that the page
 * does not need, and the department and inviter as small objects.
 */
function toPublicInvite(invite) {
  // Find the department row of the invite. "?? null" gives null when no row matches.
  const department = departments.find((candidate) => candidate.id === invite.departmentId) ?? null;
  // Find the admin who sent the invite. It is undefined when no user matches.
  const inviter = users.find((candidate) => candidate.id === invite.invitedById);

  // Build a new object with only the fields the invite page shows.
  // In Phase 2 this is a Prisma query with "include" for the department and the inviter.
  return {
    email: invite.email,
    name: invite.name,
    role: invite.role,
    jobTitle: invite.jobTitle,
    // The full department object ({ id, name }), or null.
    department,
    // Only the id and name of the inviter, never their email or password.
    invitedBy: inviter ? { id: inviter.id, name: inviter.name } : null,
    expiresAt: invite.expiresAt,
  };
}

/** Find an invite that can still be used, or throw the matching API error. */
function findUsableInvite(token) {
  // Look for the invite whose token matches the token in the link.
  const invite = invites.find((candidate) => candidate.token === token);

  // No invite has this token: the link is wrong.
  if (!invite) {
    // 404 Not Found: there is no such invite.
    throw new ApiError({
      status: 404,
      code: 'INVITE_NOT_FOUND',
      message: 'This invite link is not valid. Check the link in your email, or ask your admin for a new invite.',
    });
  }
  // The person already set a password with this invite.
  if (invite.status === 'accepted') {
    // 409 Conflict: the request clashes with the current state of the invite.
    throw new ApiError({
      status: 409,
      code: 'INVITE_ALREADY_USED',
      message: 'This invite was already used. Log in with your email and password.',
    });
  }
  // The expiry time is now or in the past. Date objects compare by their time value.
  if (new Date(invite.expiresAt) <= new Date()) {
    // 410 Gone: the invite existed, but it cannot be used any more.
    throw new ApiError({
      status: 410,
      code: 'INVITE_EXPIRED',
      message: 'This invite link has expired. Ask your HR or L&D admin to send a new one.',
    });
  }
  // All checks passed: give the invite row back to the caller.
  return invite;
}

/**
 * POST /api/auth/login
 * Body:    { email, password }
 * 200:     { user, token }
 * 401:     INVALID_CREDENTIALS
 * 403:     ACCOUNT_DEACTIVATED
 */
// "async" makes the function return a Promise, like fetch() does.
export async function login({ email, password }) {
  // Pretend the request travels over the network.
  await wait(LATENCY_MS);

  // Find the user by email. Emails are stored in lower case, so compare in lower case.
  // In Phase 2: prisma.user.findUnique({ where: { email } }).
  const user = users.find((candidate) => candidate.email === email.toLowerCase());

  // Same message for "no such email" and "wrong password", so an attacker
  // cannot use the login form to find out which emails have accounts.
  // In Phase 2 the API compares the password with bcrypt.compare(), not with "!==".
  if (!user || user.password !== password) {
    // 401 Unauthorized: the email and password do not match an account.
    throw new ApiError({ status: 401, code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' });
  }

  // The password is correct, but an admin switched this account off.
  if (user.status === 'deactivated') {
    // 403 Forbidden: we know who you are, but you may not log in.
    throw new ApiError({
      status: 403,
      code: 'ACCOUNT_DEACTIVATED',
      message: 'This account is deactivated. Contact your HR or L&D admin.',
    });
  }

  // Success: send the user without the password, and a new session token.
  return { user: toPublicUser(user), token: createMockToken(user) };
}

/**
 * GET /api/auth/me
 * 200:     user   (the user of the session token)
 * 401:     UNAUTHENTICATED
 *
 * The app calls it once when it starts, to find out if the stored session
 * is still valid.
 */
export async function getCurrentUser() {
  // Pretend the request travels over the network (shorter wait than login).
  await wait(SESSION_CHECK_LATENCY_MS);
  // Find the user of the stored token (or throw 401), then remove the password.
  return toPublicUser(requireRequestUser());
}

/**
 * GET /api/invites/:token
 * 200:     { email, name, role, jobTitle, department: { id, name }, invitedBy: { id, name }, expiresAt }
 * 404:     INVITE_NOT_FOUND
 * 409:     INVITE_ALREADY_USED
 * 410:     INVITE_EXPIRED
 *
 * No login is needed: the person does not have an account yet.
 * The token in the link is the proof that the admin invited them.
 */
export async function getInvite(token) {
  // Pretend the request travels over the network.
  await wait(LATENCY_MS);
  // Check the invite (or throw 404, 409 or 410), then send only its public fields.
  return toPublicInvite(findUsableInvite(token));
}

/**
 * POST /api/invites/:token/accept
 * Body:    { password }
 * 201:     { user, token }
 * 404, 409, 410: the same errors as getInvite()
 * 422:     VALIDATION_ERROR (field "password")
 *
 * The admin already chose the name, role, department and job title, so the
 * new employee sends only a password.
 */
export async function acceptInvite({ token, password }) {
  // Pretend the request travels over the network.
  await wait(LATENCY_MS);

  // Check the invite again. It can expire or be used while the form is open.
  const invite = findUsableInvite(token);

  // The server checks the password again: never trust only the browser.
  // Someone can send a request without the form, so the rules must hold here too.
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    // 422 Unprocessable Content: the request is readable, but the data breaks a rule.
    // "field" tells the form which input to mark with the message.
    throw new ApiError({
      status: 422,
      code: 'VALIDATION_ERROR',
      message: 'Use 8 to 72 characters.',
      field: 'password',
    });
  }

  // Build the new user row. Most fields come from the invite that the admin filled in.
  const user = {
    // A unique id. crypto.randomUUID() is built into modern browsers and Node.
    // In Phase 2 the database (Prisma @default(uuid())) makes the id.
    id: `usr_${crypto.randomUUID()}`,
    name: invite.name,
    email: invite.email,
    // Stored as plain text only in this mock. Phase 2 stores a bcrypt hash.
    password,
    role: invite.role,
    // A new account can log in at once.
    status: 'active',
    departmentId: invite.departmentId,
    jobTitle: invite.jobTitle,
    managerId: invite.managerId,
    // The trainer the admin chose in the invite, or null (the manager picks one later).
    trainerId: invite.trainerId ?? null,
    // No profile picture yet.
    avatarUrl: null,
    // The current time as an ISO 8601 string, like "2026-12-06T10:00:00.000Z".
    createdAt: new Date().toISOString(),
    // The next free HR staff number, like "SF-1011".
    employeeId: nextEmployeeId(),
  };
  // Add the row to the mock table (Phase 2: prisma.user.create()).
  // saveUsers() below keeps it in localStorage, so it stays after a page reload.
  users.push(user);

  // Mark the invite as used, so the same link cannot make a second account.
  // In Phase 2 the user insert and this update run in one database transaction.
  invite.status = 'accepted';
  // Save when it was accepted: the same moment the user was created.
  invite.acceptedAt = user.createdAt;
  // Store both tables, so the new account still exists after a refresh.
  saveUsers();
  saveInvites();

  // Log the new person in at once: send the public user and a session token.
  return { user: toPublicUser(user), token: createMockToken(user) };
}
