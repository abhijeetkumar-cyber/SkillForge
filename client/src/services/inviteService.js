// The invite statuses and how long a new invite link works.
import { INVITE_STATUS } from '@/constants/invites';
// The role names, to check the admin role and the manager of a new trainee.
import { ROLES } from '@/constants/roles';
// The mock tables.
import { departments } from '@/data/departments';
import { invites, saveInvites } from '@/data/invites';
import { users } from '@/data/users';
// daysFromNow(n) gives the ISO date of today plus n days.
import { daysFromNow } from '@/lib/dates';
// wait() imitates network time.
import { wait } from '@/lib/wait';
// The same rules as the "Invite user" form.
import { bulkInviteSchema, createInviteSchema } from '@/schemas/inviteSchemas';
// 403 when the role may not do this.
import { requireRole } from '@/services/accessRules';
// The error every service throws.
import { ApiError } from '@/services/apiError';
// The logged-in user of this "request", or a 401 error.
import { requireRequestUser } from '@/services/mockSession';
// The admin's settings: how many days an invite link works.
import { currentSettings } from '@/services/settingsService';

/*
 * Mock of the invite admin API (Phase 2: Express + Prisma). Only an admin invites people:
 *   GET    /api/invites        listInvites()
 *   POST   /api/invites        createInvite({ name, email, role, departmentId, jobTitle, managerId, trainerId })
 *   POST   /api/invites/bulk   createInvites({ people: [{ name, email }], role, departmentId, jobTitle, managerId, trainerId })
 *   POST   /api/invites/:id/resend   resendInvite(id)   (a new link and a new expiry date)
 *   DELETE /api/invites/:id    revokeInvite(id)   (cancel)
 * Phase 1 sends no email: the admin copies the link from the list and sends it.
 * The person opens the link /invite/<token>; authService.getInvite() and acceptInvite()
 * (the existing accept page) do the rest.
 */

// Fake network time, in milliseconds.
const LATENCY_MS = 450;
// The 403 message for every other role.
const ADMIN_ONLY = 'Only an admin can invite people.';

/** The status the admin sees: pending, accepted (used) or expired (worked out from expiresAt). */
function statusOf(invite, now) {
  // A used invite stays "accepted", whatever its date.
  if (invite.status === INVITE_STATUS.ACCEPTED) return INVITE_STATUS.ACCEPTED;
  // Not used, and the expiry time has passed.
  if (new Date(invite.expiresAt) <= now) return INVITE_STATUS.EXPIRED;
  // Not used and still valid.
  return INVITE_STATUS.PENDING;
}

/** A small { id, name } for a user id, or null. */
function nameOf(userId) {
  // Find the user row.
  const person = users.find((candidate) => candidate.id === userId);
  // Only the id and name leave the "server".
  return person ? { id: person.id, name: person.name } : null;
}

/** One invite as the admin list shows it. Unlike getInvite(), it carries the link path. */
function toAdminInvite(invite, now) {
  // The department row of the invite.
  const department = departments.find((candidate) => candidate.id === invite.departmentId);
  // The fields of the list row.
  const status = statusOf(invite, now);
  return {
    id: invite.id,
    name: invite.name,
    email: invite.email,
    role: invite.role,
    jobTitle: invite.jobTitle,
    // { id, name } or null.
    department: department ? { id: department.id, name: department.name } : null,
    manager: nameOf(invite.managerId),
    // The trainer chosen for a new trainee, or null.
    trainer: nameOf(invite.trainerId),
    invitedBy: nameOf(invite.invitedById),
    status,
    // The path of the link. The page adds the site address (window.location.origin).
    // Only the admin gets it: the token is the secret part of the invite.
    invitePath: `/invite/${invite.token}`,
    createdAt: invite.createdAt,
    expiresAt: invite.expiresAt,
    acceptedAt: invite.acceptedAt,
    // When the admin last sent a new link, and how many times (0 for a new invite).
    resentAt: invite.resentAt ?? null,
    resendCount: invite.resendCount ?? 0,
    // An invite that was used made an account; it stays in the list as a record.
    permissions: { canRevoke: status !== INVITE_STATUS.ACCEPTED, canCopyLink: status === INVITE_STATUS.PENDING, canResend: status !== INVITE_STATUS.ACCEPTED },
  };
}

/** A 422 error for one form field. */
function invalid(field, message) {
  // 422 Unprocessable Content, with the field the form marks.
  return new ApiError({ status: 422, code: 'VALIDATION_ERROR', message, field });
}

/**
 * GET /api/invites
 * 200:  { items: [invite], total }   newest first
 * 401:  UNAUTHENTICATED   403: FORBIDDEN (not an admin)
 */
export async function listInvites() {
  // The logged-in user, or 401.
  const viewer = requireRequestUser();
  // Imitate network time.
  await wait(LATENCY_MS);
  // Only an admin.
  requireRole(viewer, [ROLES.ADMIN], ADMIN_ONLY);
  // One "now" for the whole request.
  const now = new Date();
  // Every invite in the admin shape, newest first.
  const items = invites.map((invite) => toAdminInvite(invite, now)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { items, total: items.length };
}

/**
 * POST /api/invites
 * Body: { name, email, role, departmentId, jobTitle, managerId }
 * 201:  invite (the admin shape, with invitePath)
 * 401:  UNAUTHENTICATED   403: FORBIDDEN (not an admin)
 * 409:  USER_EXISTS (an account has this email), INVITE_EXISTS (a pending invite has it); field "email"
 * 422:  VALIDATION_ERROR with the field (bad value, unknown department, managerId not a manager)
 */
export async function createInvite(input) {
  // The logged-in user, or 401.
  const viewer = requireRequestUser();
  // Imitate network time.
  await wait(LATENCY_MS);
  // Only an admin.
  requireRole(viewer, [ROLES.ADMIN], ADMIN_ONLY);
  // Check the body with the form's schema again: never trust the browser.
  const parsed = createInviteSchema.safeParse(input);
  if (!parsed.success) {
    // The first problem, with the field the form marks.
    const issue = parsed.error.issues[0];
    throw invalid(String(issue.path[0] ?? ''), issue.message);
  }
  const now = new Date();
  // Check the ids and the email, then make the row (throws the first problem).
  const invite = buildInvite(parsed.data, viewer, now);
  invites.push(invite);
  saveInvites();
  return toAdminInvite(invite, now);
}

/**
 * Check the shared fields of an invite (department, manager, trainer). Throws a 422 with the field.
 * The same checks for one invite and for a batch.
 */
function checkSharedFields(values) {
  // The department must exist.
  if (!departments.some((department) => department.id === values.departmentId)) {
    throw invalid('departmentId', 'Choose a department from the list.');
  }
  // The manager (trainees only) must be an active manager.
  if (values.managerId) {
    const manager = users.find((candidate) => candidate.id === values.managerId);
    if (!manager || manager.role !== ROLES.MANAGER || manager.status !== 'active') {
      throw invalid('managerId', 'Choose a manager from the list.');
    }
  }
  // The trainer (trainees only) must be an active trainer.
  if (values.trainerId) {
    const trainer = users.find((candidate) => candidate.id === values.trainerId);
    if (values.role !== ROLES.EMPLOYEE || !trainer || trainer.role !== ROLES.TRAINER || trainer.status !== 'active') {
      throw invalid('trainerId', 'Choose a trainer from the list (trainees only).');
    }
  }
}

/** Check one invite and make its row. Throws 409 (email used) or 422 (bad field). The caller saves it. */
function buildInvite(values, viewer, now) {
  checkSharedFields(values);
  // An account with this email exists: an invite would make a second account.
  if (users.some((person) => person.email === values.email)) {
    throw new ApiError({ status: 409, code: 'USER_EXISTS', message: 'A person with this email already has an account.', field: 'email' });
  }
  // A pending invite has this email: send that link again instead of a second one.
  if (invites.some((invite) => invite.email === values.email && statusOf(invite, now) === INVITE_STATUS.PENDING)) {
    throw new ApiError({ status: 409, code: 'INVITE_EXISTS', message: 'This email already has a pending invite. Copy or resend its link from the list.', field: 'email' });
  }
  return {
    // A unique id and a long random token (the secret part of the link).
    id: `inv_${crypto.randomUUID()}`,
    token: crypto.randomUUID().replaceAll('-', ''),
    email: values.email,
    name: values.name,
    role: values.role,
    departmentId: values.departmentId,
    jobTitle: values.jobTitle,
    // Only trainees have a manager and a trainer.
    managerId: values.role === ROLES.EMPLOYEE ? values.managerId : null,
    trainerId: values.role === ROLES.EMPLOYEE ? (values.trainerId ?? null) : null,
    invitedById: viewer.id,
    status: INVITE_STATUS.PENDING,
    // The link works for the number of days in the admin's settings.
    expiresAt: daysFromNow(currentSettings().inviteValidDays),
    acceptedAt: null,
    resentAt: null,
    resendCount: 0,
    createdAt: now.toISOString(),
  };
}

/**
 * POST /api/invites/bulk
 * Body: { people: [{ name, email }], role, departmentId, jobTitle, managerId, trainerId }
 * 201:  { created: [invite], failed: [{ name, email, message }] }
 *       Each person is checked alone: one used email does not stop the others.
 * 403:  FORBIDDEN   422: VALIDATION_ERROR (a shared field, or the list itself)
 */
export async function createInvites(input) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN], ADMIN_ONLY);
  // The list and the shared fields (422 with the field, like "people.2.email").
  const parsed = bulkInviteSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw invalid(issue.path.join('.'), issue.message);
  }
  const { people, ...shared } = parsed.data;
  // A wrong shared field fails the whole batch.
  checkSharedFields(shared);
  const now = new Date();
  const created = [];
  const failed = [];
  // The emails of this batch, so the same email twice in the list fails the second time.
  const seen = new Set();
  for (const person of people) {
    if (seen.has(person.email)) {
      failed.push({ ...person, message: 'This email is in the list twice.' });
      continue;
    }
    seen.add(person.email);
    try {
      const invite = buildInvite({ ...shared, ...person }, viewer, now);
      invites.push(invite);
      created.push(invite);
    } catch (error) {
      // A 409 or 422 for this person only.
      if (!(error instanceof ApiError)) throw error;
      failed.push({ ...person, message: error.message });
    }
  }
  // One save for the batch.
  if (created.length > 0) saveInvites();
  return { created: created.map((invite) => toAdminInvite(invite, now)), failed };
}

/**
 * POST /api/invites/:id/resend
 * A new token (the old link stops working) and a new expiry date. Works for pending and expired invites.
 * 200:  invite (with the new invitePath)
 * 403:  FORBIDDEN   404: INVITE_NOT_FOUND   409: INVITE_ALREADY_USED
 */
export async function resendInvite(id) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN], ADMIN_ONLY);
  const invite = invites.find((candidate) => candidate.id === id);
  if (!invite) throw new ApiError({ status: 404, code: 'INVITE_NOT_FOUND', message: 'This invite does not exist any more.' });
  // A used invite made an account: there is nothing to send.
  if (invite.status === INVITE_STATUS.ACCEPTED) {
    throw new ApiError({ status: 409, code: 'INVITE_ALREADY_USED', message: 'This invite was already used. The person can log in.' });
  }
  // An account with this email was made in another way: a new link would make a second account.
  if (users.some((person) => person.email === invite.email)) {
    throw new ApiError({ status: 409, code: 'USER_EXISTS', message: 'A person with this email already has an account.' });
  }
  const now = new Date();
  // A new secret: the old link answers "not valid" from now on.
  invite.token = crypto.randomUUID().replaceAll('-', '');
  invite.expiresAt = daysFromNow(currentSettings().inviteValidDays);
  invite.resentAt = now.toISOString();
  invite.resendCount = (invite.resendCount ?? 0) + 1;
  saveInvites();
  return toAdminInvite(invite, now);
}

/**
 * DELETE /api/invites/:id
 * 204:  (no body; the mock resolves with { id })
 * 401:  UNAUTHENTICATED   403: FORBIDDEN (not an admin)
 * 404:  INVITE_NOT_FOUND   409: INVITE_ALREADY_USED (the account exists; deactivate it instead)
 */
export async function revokeInvite(id) {
  // The logged-in user, or 401.
  const viewer = requireRequestUser();
  // Imitate network time.
  await wait(LATENCY_MS);
  // Only an admin.
  requireRole(viewer, [ROLES.ADMIN], ADMIN_ONLY);
  // Find the row.
  const index = invites.findIndex((invite) => invite.id === id);
  if (index === -1) {
    throw new ApiError({ status: 404, code: 'INVITE_NOT_FOUND', message: 'This invite does not exist any more.' });
  }
  // A used invite already made an account: revoking it would change nothing.
  if (invites[index].status === INVITE_STATUS.ACCEPTED) {
    throw new ApiError({ status: 409, code: 'INVITE_ALREADY_USED', message: 'This invite was already used, so it cannot be revoked.' });
  }
  // Remove it: the link now answers 404 "This invite link is not valid".
  invites.splice(index, 1);
  saveInvites();
  return { id };
}
