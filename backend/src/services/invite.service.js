/**
 * Invitations (ADR-011 §1, plan Section 5.1, decision D14).
 *
 * Who may invite:
 *   admin    every role; a trainee invite names the trainee's manager
 *   manager  trainees and trainers INTO THEIR OWN TEAM: the API sets managerId
 *            to the manager, whatever the request says. A manager sees,
 *            resends and revokes only the invites they sent.
 *
 * The account does NOT exist until the person accepts. The link's token is
 * sent by email, and shown once to an admin (the answer of create and resend); only its
 * hash is stored. Emails are sent AFTER the database change; a failed email is
 * saved as emailStatus 'failed' and never undoes the invite.
 */

const mongoose = require('mongoose');
const { Invitation, User, Department, Settings, Counter, TrainerAssignment } = require('../models');
const { ROLES, ROLE_LABELS, INVITE_STATUS, EMAIL_STATUS, USER_STATUS } = require('../models/enums');
const { ApiError } = require('../utils/ApiError');
const { logger } = require('../utils/logger');
const { hashPassword, weakPasswordProblem } = require('../utils/password');
const { generateToken, hashToken, looksLikeToken } = require('../utils/tokens');
const { toStaffInvite, toPublicInvite, toPublicUser } = require('./presenters');
const { recordAudit } = require('./audit.service');
const { sendEmail } = require('./email/email.service');

const DAY_MS = 24 * 60 * 60 * 1000;
const POPULATE = [
  { path: 'departmentId', select: 'name' },
  { path: 'managerId', select: 'name' },
  { path: 'trainerId', select: 'name' },
  { path: 'invitedById', select: 'name' },
];

// ---------- Errors (the mock's codes and messages) ----------

const invalid = (field, message) => new ApiError({ status: 422, code: 'VALIDATION_ERROR', message, field });
const notFound = () => new ApiError({ status: 404, code: 'INVITE_NOT_FOUND', message: 'This invite does not exist any more.' });
const userExists = (field = 'email') => new ApiError({ status: 409, code: 'USER_EXISTS', message: 'A person with this email already has an account.', field });
const inviteExists = () =>
  new ApiError({ status: 409, code: 'INVITE_EXISTS', message: 'This email already has a pending invite. Resend it from the list to get a new link.', field: 'email' });

// ---------- Rules ----------

/**
 * Applies the role rules to the form values. Returns the values to save.
 * Admin: the mock's rules. Manager: D14 (own team only).
 */
function resolveValues(viewer, input) {
  const isTrainee = input.role === ROLES.EMPLOYEE;

  if (viewer.role === ROLES.MANAGER) {
    if (![ROLES.EMPLOYEE, ROLES.TRAINER].includes(input.role)) throw invalid('role', 'Managers can invite trainees and trainers only.');
    if (input.trainerId && !isTrainee) throw invalid('trainerId', 'Choose a trainer from the list (trainees only).');
    // The new person joins this manager's team.
    return { ...input, managerId: viewer._id, trainerId: isTrainee ? input.trainerId : null };
  }

  // Admin.
  if (input.trainerId && !isTrainee) throw invalid('trainerId', 'Choose a trainer from the list (trainees only).');
  if (isTrainee && !input.managerId) throw invalid('managerId', 'Choose the trainee’s manager.');
  return { ...input, managerId: isTrainee ? input.managerId : null, trainerId: isTrainee ? input.trainerId : null, checkManagerId: input.managerId };
}

/** The department, manager and trainer must exist (and be active). Throws 422 with the field. */
async function checkReferences(values) {
  if (!(await Department.exists({ _id: values.departmentId }))) throw invalid('departmentId', 'Choose a department from the list.');

  // An admin's managerId is checked even when the role drops it (the mock does the same).
  const managerId = values.checkManagerId ?? values.managerId;
  if (managerId) {
    const manager = await User.findById(managerId).select('role status');
    if (!manager || manager.role !== ROLES.MANAGER || manager.status !== USER_STATUS.ACTIVE) throw invalid('managerId', 'Choose a manager from the list.');
  }
  if (values.trainerId) {
    const trainer = await User.findById(values.trainerId).select('role status');
    if (!trainer || trainer.role !== ROLES.TRAINER || trainer.status !== USER_STATUS.ACTIVE) {
      throw invalid('trainerId', 'Choose a trainer from the list (trainees only).');
    }
  }
}

/**
 * The email must be free: no account (409 USER_EXISTS) and no usable pending
 * invite (409 INVITE_EXISTS). An old pending invite that EXPIRED is closed
 * (revoked) here, so the new one can take its place.
 */
async function claimEmail(email, now) {
  if (await User.exists({ email })) throw userExists();
  await Invitation.updateMany(
    { email, status: INVITE_STATUS.PENDING, expiresAt: mongoose.trusted({ $lte: now }) },
    { $set: { status: INVITE_STATUS.REVOKED, revokedAt: now } },
  );
  if (await Invitation.exists({ email, status: INVITE_STATUS.PENDING })) throw inviteExists();
}

/** Sends the invitation email and saves what happened. Never throws. */
async function deliver(invite, token, inviter) {
  const department = await Department.findById(invite.departmentId).select('name');
  try {
    await sendEmail({
      to: { email: invite.email, name: invite.name },
      template: 'invitation',
      data: {
        name: invite.name,
        inviterName: inviter.name,
        roleLabel: ROLE_LABELS[invite.role],
        departmentName: department?.name,
        token,
        expiresAt: invite.expiresAt,
      },
    });
    invite.emailStatus = EMAIL_STATUS.SENT;
    invite.emailError = null;
  } catch (error) {
    logger.warn({ err: { message: error.message }, inviteId: String(invite._id) }, 'Invitation email failed');
    invite.emailStatus = EMAIL_STATUS.FAILED;
    invite.emailError = String(error.message).slice(0, 500);
  }
  invite.lastSentAt = new Date();
  await Invitation.updateOne(
    { _id: invite._id },
    { $set: { emailStatus: invite.emailStatus, emailError: invite.emailError, lastSentAt: invite.lastSentAt } },
  );
}

/** Saves one new invite. Returns { invite, token }. Throws 409/422. The caller sends the email. */
async function insertInvite(values, viewer, now, validDays) {
  await claimEmail(values.email, now);
  const token = generateToken();
  try {
    const invite = await Invitation.create({
      email: values.email,
      name: values.name,
      role: values.role,
      departmentId: values.departmentId,
      jobTitle: values.jobTitle,
      managerId: values.managerId,
      trainerId: values.trainerId,
      invitedById: viewer._id,
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + validDays * DAY_MS),
    });
    return { invite, token };
  } catch (error) {
    // Two requests for the same email at the same moment: the partial unique index stops the second.
    if (error.code === 11000 && error.keyPattern?.email) throw inviteExists();
    throw error;
  }
}

/**
 * The answer of create and resend. Only an ADMIN gets the link itself (audit finding M-8): whoever holds
 * the link can make the account, so a manager could otherwise open it and log in as the new person.
 * For everyone else the link goes only to the invited person's inbox, which also proves the address is theirs.
 */
const presentWithToken = async (viewer, invite, token, now) =>
  toStaffInvite(await Invitation.findById(invite._id).populate(POPULATE), { now, token: viewer.role === ROLES.ADMIN ? token : null });

/** The invite a viewer may act on (admins: any; managers: their own). Revoked counts as gone (the mock deletes it). */
async function findManagedInvite(viewer, id) {
  if (!mongoose.isValidObjectId(id)) throw notFound();
  const filter = { _id: id, status: mongoose.trusted({ $ne: INVITE_STATUS.REVOKED }) };
  if (viewer.role === ROLES.MANAGER) filter.invitedById = viewer._id;
  const invite = await Invitation.findOne(filter);
  if (!invite) throw notFound();
  return invite;
}

// ---------- Staff endpoints ----------

/** GET /invites → { items, total }, newest first. Managers: only their own. */
async function listInvites(viewer, { now = new Date() } = {}) {
  const filter = { status: mongoose.trusted({ $in: [INVITE_STATUS.PENDING, INVITE_STATUS.ACCEPTED] }) };
  if (viewer.role === ROLES.MANAGER) filter.invitedById = viewer._id;
  const invites = await Invitation.find(filter).sort({ createdAt: -1 }).populate(POPULATE);
  const items = invites.map((invite) => toStaffInvite(invite, { now }));
  return { items, total: items.length };
}

/** GET /invites/options → the choices of the invite forms, for this viewer. */
async function getInviteOptions(viewer) {
  const option = (doc) => ({ id: String(doc._id), name: doc.name });
  const departments = await Department.find().sort({ name: 1 }).collation({ locale: 'en' });
  const managers =
    viewer.role === ROLES.MANAGER ? [viewer] : await User.find({ role: ROLES.MANAGER, status: USER_STATUS.ACTIVE }).sort({ name: 1 });
  const trainers = await User.find({ role: ROLES.TRAINER, status: USER_STATUS.ACTIVE }).sort({ name: 1 });
  return { departments: departments.map(option), managers: managers.map(option), trainers: trainers.map(option) };
}

/** POST /invites → the new invite with its emailStatus (and, for an admin, the one-time invitePath). */
async function createInvite(viewer, input, { ctx }) {
  const values = resolveValues(viewer, input);
  await checkReferences(values);
  const now = new Date();
  const { inviteValidDays } = await Settings.getSettings();
  const { invite, token } = await insertInvite(values, viewer, now, inviteValidDays);
  await deliver(invite, token, viewer);
  await recordAudit({ actor: viewer, action: 'invite.create', target: { type: 'invitation', id: invite._id }, changes: { email: invite.email, role: invite.role }, ctx });
  return presentWithToken(viewer, invite, token, now);
}

/**
 * POST /invites/bulk → { created, failed }. Each person is checked alone: a used
 * email goes to `failed` with its message and does not stop the others.
 */
async function createInvites(viewer, { people, ...shared }, { ctx }) {
  const values = resolveValues(viewer, shared);
  await checkReferences(values);
  const now = new Date();
  const { inviteValidDays } = await Settings.getSettings();

  const created = [];
  const failed = [];
  const seen = new Set();
  for (const person of people) {
    if (seen.has(person.email)) {
      failed.push({ ...person, message: 'This email is in the list twice.' });
      continue;
    }
    seen.add(person.email);
    try {
      created.push(await insertInvite({ ...values, ...person }, viewer, now, inviteValidDays));
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      failed.push({ ...person, message: error.message });
    }
  }

  // Emails after all the database work, in parallel. deliver() never throws.
  await Promise.all(created.map(({ invite, token }) => deliver(invite, token, viewer)));
  await recordAudit({ actor: viewer, action: 'invite.bulk', changes: { created: created.length, failed: failed.length }, ctx });
  return { created: await Promise.all(created.map(({ invite, token }) => presentWithToken(viewer, invite, token, now))), failed };
}

/** POST /invites/:id/resend → a new link (the old one stops working) and a new expiry date. */
async function resendInvite(viewer, id, { ctx }) {
  const invite = await findManagedInvite(viewer, id);
  if (invite.status === INVITE_STATUS.ACCEPTED) {
    throw new ApiError({ status: 409, code: 'INVITE_ALREADY_USED', message: 'This invite was already used. The person can log in.' });
  }
  if (await User.exists({ email: invite.email })) throw userExists(null);

  const now = new Date();
  const { inviteValidDays } = await Settings.getSettings();
  const token = generateToken();
  invite.tokenHash = hashToken(token);
  invite.expiresAt = new Date(now.getTime() + inviteValidDays * DAY_MS);
  invite.resendCount += 1;
  invite.emailStatus = EMAIL_STATUS.QUEUED;
  await invite.save();

  await deliver(invite, token, viewer);
  await recordAudit({ actor: viewer, action: 'invite.resend', target: { type: 'invitation', id: invite._id }, ctx });
  return presentWithToken(viewer, invite, token, now);
}

/** DELETE /invites/:id → the link stops working at once. */
async function revokeInvite(viewer, id, { ctx }) {
  const invite = await findManagedInvite(viewer, id);
  if (invite.status === INVITE_STATUS.ACCEPTED) {
    throw new ApiError({ status: 409, code: 'INVITE_ALREADY_USED', message: 'This invite was already used, so it cannot be revoked.' });
  }
  invite.status = INVITE_STATUS.REVOKED;
  invite.revokedAt = new Date();
  await invite.save();
  await recordAudit({ actor: viewer, action: 'invite.revoke', target: { type: 'invitation', id: invite._id }, ctx });
}

// ---------- Public endpoints (the person has no account yet) ----------

/** Why a token cannot be used: 404 (unknown or revoked), 409 (used) or 410 (expired). */
function unusableError(invite, now) {
  if (!invite || invite.status === INVITE_STATUS.REVOKED) {
    return new ApiError({
      status: 404,
      code: 'INVITE_NOT_FOUND',
      message: 'This invite link is not valid. Check the link in your email, or ask your admin for a new invite.',
    });
  }
  if (invite.status === INVITE_STATUS.ACCEPTED) {
    return new ApiError({ status: 409, code: 'INVITE_ALREADY_USED', message: 'This invite was already used. Log in with your email and password.' });
  }
  if (invite.expiresAt <= now) {
    return new ApiError({ status: 410, code: 'INVITE_EXPIRED', message: 'This invite link has expired. Ask your HR or L&D admin to send a new one.' });
  }
  return null;
}

/** GET /invites/:token → the public invite details, or 404 / 409 / 410. */
async function getPublicInvite(token, { now = new Date() } = {}) {
  const invite = looksLikeToken(token)
    ? await Invitation.findOne({ tokenHash: hashToken(token) }).populate([
        { path: 'departmentId', select: 'name' },
        { path: 'invitedById', select: 'name' },
      ])
    : null;
  const error = unusableError(invite, now);
  if (error) throw error;
  return toPublicInvite(invite);
}

/**
 * POST /invites/:token/accept → 201 { user }. Does not log in (the person goes to /login).
 *
 * ONE TRANSACTION: the invite becomes 'accepted', the user is created, and the
 * first trainer assignment is saved, or nothing at all happens. Using the invite
 * is atomic (only a pending, unexpired invite matches), so the same link cannot
 * make two accounts, even when two requests arrive at the same moment.
 */
async function acceptInvite(token, { password }, { ctx }) {
  const now = new Date();
  if (!looksLikeToken(token)) throw unusableError(null, now);
  const tokenHash = hashToken(token);
  // bcrypt before the transaction: it is slow, and transactions should be short.
  const passwordHash = await hashPassword(password);

  let user;
  try {
    await mongoose.connection.transaction(async () => {
      const invite = await Invitation.findOneAndUpdate(
        { tokenHash, status: INVITE_STATUS.PENDING, expiresAt: mongoose.trusted({ $gt: now }) },
        { $set: { status: INVITE_STATUS.ACCEPTED, acceptedAt: now } },
        { returnDocument: 'after' },
      );
      if (!invite) {
        // Find out why (unknown, used, revoked or expired). The fallback covers a change between the two reads.
        throw unusableError(await Invitation.findOne({ tokenHash }), now) ?? unusableError(null, now);
      }

      // Refused here, the transaction puts the invite back to pending and the person can try again.
      const weak = weakPasswordProblem(password, { email: invite.email });
      if (weak) throw invalid('password', weak);

      // The people and department named in the invite may have changed since it was sent
      // (security audit 2026-12-15, finding M-6). A deactivated inviter or manager, or a deleted
      // department, ends the invite; a trainer who left is dropped (the manager chooses a new one).
      const staleInvite = () =>
        new ApiError({ status: 410, code: 'INVITE_OUTDATED', message: 'This invite is no longer valid. Ask your HR or L&D admin to send a new one.' });
      const activeWithRole = async (id, roles) => {
        if (!id) return null;
        const person = await User.findById(id).select('role status');
        return person && person.status === USER_STATUS.ACTIVE && roles.includes(person.role) ? person : null;
      };
      if (!(await activeWithRole(invite.invitedById, [ROLES.ADMIN, ROLES.MANAGER]))) throw staleInvite();
      if (!(await Department.exists({ _id: invite.departmentId }))) throw staleInvite();
      if (invite.managerId && !(await activeWithRole(invite.managerId, [ROLES.MANAGER]))) throw staleInvite();
      if (invite.trainerId && !(await activeWithRole(invite.trainerId, [ROLES.TRAINER]))) invite.trainerId = null;

      user = await User.create({
        name: invite.name,
        email: invite.email,
        passwordHash,
        role: invite.role,
        departmentId: invite.departmentId,
        jobTitle: invite.jobTitle,
        employeeId: await Counter.nextEmployeeId(),
        managerId: invite.managerId,
        trainerId: invite.trainerId,
      });
      invite.acceptedUserId = user._id;
      await invite.save();

      if (invite.trainerId) {
        await TrainerAssignment.create({ traineeId: user._id, trainerId: invite.trainerId, assignedById: invite.invitedById, assignedAt: now });
      }
    });
  } catch (error) {
    // The email got an account another way in the meantime: the unique index refused the
    // user, and the transaction undid everything (the invite is still pending).
    if (error.code === 11000 && error.keyPattern?.email) throw userExists(null);
    throw error;
  }

  await recordAudit({ actor: user, action: 'invite.accept', target: { type: 'user', id: user._id }, changes: { role: user.role }, ctx });

  // The "account created" email, after the commit. A failure is logged; the account stays.
  sendEmail({ to: { email: user.email, name: user.name }, template: 'accountCreated', data: { name: user.name, email: user.email } }).catch((error) =>
    logger.warn({ err: { message: error.message }, userId: String(user._id) }, 'Account created email failed'),
  );

  return { user: toPublicUser(user) };
}

module.exports = {
  listInvites,
  getInviteOptions,
  createInvite,
  createInvites,
  resendInvite,
  revokeInvite,
  getPublicInvite,
  acceptInvite,
  // The same role and reference rules for an account an admin makes directly (user.service.js createAccount).
  resolveValues,
  checkReferences,
};
