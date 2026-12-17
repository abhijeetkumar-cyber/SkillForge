/**
 * Users (Phase 3): the mock's adminUserService and userService
 * (client/src/services/adminUserService.js, userService.js), on MongoDB.
 *
 * Admin only:
 *   GET    /admin/users?search=&role=&departmentId=&status=   listUsers
 *   POST   /admin/users                                      createAccount (no invite: the admin sets the password)
 *   PATCH  /admin/users/:id                                   updateUser
 *   POST   /admin/users/:id/status                            setUserStatus (deactivate / reactivate)
 *   DELETE /admin/users/:id                                   deleteUser (only without history)
 * Pickers:
 *   GET    /users?role=trainer   managers and admins           listTrainerOptions
 *   GET    /users?role=manager   admins                        listManagerOptions
 *
 * New people join through an invite (invite.service.js), or an admin makes the
 * account directly with a password (createAccount), for example when email
 * cannot reach the person. A person with any
 * history is never deleted: the admin deactivates the account instead (they
 * cannot log in, and the history stays).
 *
 * Rules that keep the teams whole (the mock's rules):
 * - A manager who still has a team cannot change role or be deactivated.
 * - A trainer who still has trainees cannot change role or be deactivated.
 * - An admin cannot change their own role or deactivate themselves; the last active admin stays.
 */

const mongoose = require('mongoose');
const { User, Department, Course, Group, Invitation, TrainerAssignment, Session, PasswordReset, TraineeResource, Enrollment, LearningPath, Submission, AttemptGrant, Notification, Counter } = require('../models');
const { ROLES, USER_STATUS, INVITE_STATUS } = require('../models/enums');
const { hashPassword, weakPasswordProblem } = require('../utils/password');
const { resolveValues, checkReferences } = require('./invite.service');
const { ApiError } = require('../utils/ApiError');
const { logger } = require('../utils/logger');
const { sameId } = require('./access.service');
const { changeTrainer, requireActiveTrainer, notifyTrainerChange } = require('./trainer.service');
const { deleteUserSessions } = require('./session.service');
const { recordAudit } = require('./audit.service');
const { sendEmail } = require('./email/email.service');
const { idOf, iso, nameRef } = require('./presenters');

const POPULATE = [
  { path: 'departmentId', select: 'name' },
  { path: 'managerId', select: 'name' },
  { path: 'trainerId', select: 'name' },
];

const invalid = (field, message) => new ApiError({ status: 422, code: 'VALIDATION_ERROR', message, field });
const userNotFound = () => new ApiError({ status: 404, code: 'USER_NOT_FOUND', message: 'This user does not exist.' });
const conflict = (code, message, field = null) => new ApiError({ status: 409, code, message, field });

/** A search text as a safe regular expression: ".*" typed by a user matches the two characters, not everything. */
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------- History: what stops a delete ----------

/**
 * Every collection that points to a user, with the words the 409 message uses.
 * A delete must never leave a broken link, so a person who appears in any of
 * them keeps their account (deactivate instead). Later phases add their
 * collections here: course assignments (6), completed activities, handed-in or
 * reviewed work and certificates (7), trainee resources (5).
 *
 * Not history: the person's own trainer rows as a TRAINEE (deleted with them),
 * their sessions and reset links, and their group memberships (removed).
 */
const HISTORY_CHECKS = [
  { label: 'own courses', model: Course, field: 'trainerId' },
  { label: 'a team', model: User, field: 'managerId' },
  { label: 'trainees', model: User, field: 'trainerId' },
  { label: 'trainer assignments', model: TrainerAssignment, field: 'trainerId' },
  { label: 'trainer assignments', model: TrainerAssignment, field: 'assignedById' },
  { label: 'groups', model: Group, field: 'ownerId' },
  { label: 'sent invites', model: Invitation, field: 'invitedById' },
  { label: 'trainee resources', model: TraineeResource, field: 'traineeId' },
  { label: 'trainee resources', model: TraineeResource, field: 'addedById' },
  { label: 'course assignments', model: Enrollment, field: 'userId' },
  { label: 'course assignments', model: Enrollment, field: 'assignedById' },
  { label: 'reviews', model: Submission, field: 'reviewedById' },
  { label: 'extra attempts', model: AttemptGrant, field: 'grantedById' },
];

/** The history of one person as short phrases (no repeats). Empty: safe to delete. */
async function historyOf(userId) {
  const reasons = [];
  for (const { label, model, field } of HISTORY_CHECKS) {
    if (!reasons.includes(label) && (await model.exists({ [field]: userId }))) reasons.push(label);
  }
  return reasons;
}

/** For a list: the ids of every person with any history, in one Set (one query per check, not per person). */
async function idsWithHistory() {
  const lists = await Promise.all(HISTORY_CHECKS.map(({ model, field }) => model.distinct(field)));
  return new Set(lists.flat().filter(Boolean).map(String));
}

/** { personId: count } of ACTIVE users grouped by a field (managerId → team sizes, trainerId → trainee counts). */
async function activeCountsBy(field, ids) {
  const rows = await User.aggregate([
    { $match: { status: USER_STATUS.ACTIVE, [field]: { $in: ids } } },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.count]));
}

// ---------- Presenter ----------

/**
 * One user as the admin's table shows it (the mock's toAdminUser()).
 * Expects departmentId, managerId and trainerId populated with { name }.
 */
function toAdminUser(person, { teamSizes, traineeCounts, withHistory }) {
  const id = idOf(person);
  return {
    id,
    name: person.name,
    email: person.email,
    employeeId: person.employeeId ?? null,
    jobTitle: person.jobTitle,
    role: person.role,
    status: person.status,
    department: nameRef(person.departmentId),
    manager: nameRef(person.managerId),
    trainer: nameRef(person.trainerId),
    teamSize: person.role === ROLES.MANAGER ? (teamSizes.get(id) ?? 0) : null,
    traineeCount: person.role === ROLES.TRAINER ? (traineeCounts.get(id) ?? 0) : null,
    createdAt: iso(person.createdAt),
    // Delete only without history; otherwise the table offers "Deactivate".
    permissions: { canDelete: !withHistory.has(id) },
  };
}

/** Presents a list of users with the counts every row needs, in three queries. */
async function presentUsers(people) {
  const ids = people.map((person) => person._id);
  const [teamSizes, traineeCounts, withHistory] = await Promise.all([activeCountsBy('managerId', ids), activeCountsBy('trainerId', ids), idsWithHistory()]);
  return people.map((person) => toAdminUser(person, { teamSizes, traineeCounts, withHistory }));
}

/** One user, read again from the database, as the admin table shows it. */
async function presentOne(userId) {
  const [item] = await presentUsers([await User.findById(userId).populate(POPULATE)]);
  return item;
}

// ---------- Rules ----------

/** The user with this id, or 404. */
async function requireUser(userId) {
  const person = mongoose.isValidObjectId(userId) ? await User.findById(userId) : null;
  if (!person) throw userNotFound();
  return person;
}

/** 409 when this person may not stop being a manager, a trainer or an admin. `action` finishes the message. */
async function requireCanLeaveRole(viewer, person, action) {
  if (person.role === ROLES.MANAGER) {
    const team = await User.countDocuments({ managerId: person._id, status: USER_STATUS.ACTIVE });
    if (team > 0) throw conflict('HAS_TEAM', `${person.name} still manages ${team} people. Give them another manager first, then ${action}.`);
  }
  if (person.role === ROLES.TRAINER) {
    const trainees = await User.countDocuments({ trainerId: person._id, status: USER_STATUS.ACTIVE });
    if (trainees > 0) throw conflict('HAS_TRAINEES', `${person.name} still trains ${trainees} trainees. Give them another trainer first, then ${action}.`);
  }
  if (person.role === ROLES.ADMIN) {
    if (sameId(person._id, viewer._id)) throw conflict('OWN_ACCOUNT', `You cannot ${action} for your own account.`);
    // Only an ACTIVE admin counts. (The mock also refused changes to an already
    // deactivated admin when one active admin was left; that admin does not keep anyone out.)
    if (person.status === USER_STATUS.ACTIVE) {
      const admins = await User.countDocuments({ role: ROLES.ADMIN, status: USER_STATUS.ACTIVE });
      if (admins <= 1) throw conflict('LAST_ADMIN', 'SkillForge needs at least one active admin.');
    }
  }
}

// ---------- Admin endpoints ----------

/**
 * GET /admin/users?search=&role=&departmentId=&status=
 * 200: { items: [user], total, counts: { active, deactivated } }
 */
async function listUsers({ search = '', role, departmentId, status } = {}) {
  const filter = {};
  if (role) filter.role = role;
  if (departmentId) filter.departmentId = new mongoose.Types.ObjectId(departmentId);
  if (status) filter.status = status;
  const text = search.trim();
  if (text) {
    const pattern = new RegExp(escapeRegex(text), 'i');
    filter.$or = [{ name: pattern }, { email: pattern }, { employeeId: pattern }, { jobTitle: pattern }];
  }
  // trusted(): the filter is built here from checked values, so its $or may pass the sanitizeFilter guard.
  const people = await User.find(mongoose.trusted(filter)).populate(POPULATE).collation({ locale: 'en' }).sort({ name: 1 });
  const [active, total] = await Promise.all([User.countDocuments({ status: USER_STATUS.ACTIVE }), User.estimatedDocumentCount()]);
  const items = await presentUsers(people);
  return { items, total: items.length, counts: { active, deactivated: total - active } };
}

/**
 * PATCH /admin/users/:id  Body: { name, jobTitle, employeeId, role, departmentId, managerId, trainerId }
 * 200: user   404: USER_NOT_FOUND
 * 409: EMPLOYEE_ID_EXISTS, HAS_TEAM, HAS_TRAINEES, OWN_ACCOUNT, LAST_ADMIN
 * 422: VALIDATION_ERROR (unknown department; manager not an active manager; trainer not an active trainer)
 */
async function updateUser(viewer, userId, values, { ctx }) {
  const person = await requireUser(userId);

  if (!(await Department.exists({ _id: values.departmentId }))) throw invalid('departmentId', 'Choose a department from the list.');
  if (values.managerId) {
    const manager = await User.findById(values.managerId).select('role status');
    if (!manager || manager.role !== ROLES.MANAGER || manager.status !== USER_STATUS.ACTIVE || sameId(manager._id, person._id)) {
      throw invalid('managerId', 'Choose an active manager from the list.');
    }
  }
  // Only trainees have a trainer.
  const trainerId = values.role === ROLES.EMPLOYEE ? values.trainerId : null;
  if (trainerId) await requireActiveTrainer(trainerId, 'trainerId', 'Choose an active trainer from the list.');
  // One staff number per person.
  if (await User.exists({ employeeId: values.employeeId, _id: mongoose.trusted({ $ne: person._id }) })) {
    throw conflict('EMPLOYEE_ID_EXISTS', 'Another person has this employee ID.', 'employeeId');
  }
  if (values.role !== person.role) await requireCanLeaveRole(viewer, person, 'change the role');

  // What changed, for the audit row (names of fields and old → new values; nothing secret here).
  const fields = ['name', 'jobTitle', 'employeeId', 'role', 'departmentId', 'managerId'];
  const changes = {};
  for (const field of fields) {
    const before = person[field] == null ? null : String(person[field]);
    const after = values[field] == null ? null : String(values[field]);
    if (before !== after) changes[field] = { from: before, to: after };
  }
  const trainerChanged = !sameId(person.trainerId, trainerId) && !(person.trainerId == null && trainerId == null);
  if (trainerChanged) changes.trainerId = { from: idOf(person.trainerId), to: idOf(trainerId) };

  try {
    await mongoose.connection.transaction(async () => {
      // The trainer first: it ends the old trainer row, so a role change away from trainee passes the model's rule.
      if (trainerChanged) await changeTrainer({ trainee: person, trainerId, actor: viewer });
      Object.assign(person, {
        name: values.name,
        jobTitle: values.jobTitle,
        employeeId: values.employeeId,
        role: values.role,
        departmentId: values.departmentId,
        managerId: values.managerId,
        trainerId,
      });
      await person.save();
    });
  } catch (error) {
    // Two edits at the same moment gave two people the same number: the unique index refused the second.
    if (error.code === 11000 && error.keyPattern?.employeeId) throw conflict('EMPLOYEE_ID_EXISTS', 'Another person has this employee ID.', 'employeeId');
    throw error;
  }

  // A new trainer: the trainer and the trainee get an email (after the commit).
  if (trainerChanged && trainerId) await notifyTrainerChange({ trainee: person, trainerId, actor: viewer });
  if (Object.keys(changes).length > 0) {
    await recordAudit({ actor: viewer, action: 'user.update', target: { type: 'user', id: person._id }, changes, ctx });
  }
  return presentOne(person._id);
}

/**
 * POST /admin/users/:id/status  Body: { status: 'active' | 'deactivated' }
 * Deactivate: the person cannot log in, every session ends at once, the history stays.
 * Reactivate: they can log in again with their old password; the "account reactivated" email goes out (D2).
 * 200: user   404: USER_NOT_FOUND   409: HAS_TEAM, HAS_TRAINEES, OWN_ACCOUNT, LAST_ADMIN   422
 */
async function setUserStatus(viewer, userId, { status }, { ctx }) {
  const person = await requireUser(userId);
  const before = person.status;
  if (status === before) return presentOne(person._id);

  if (status === USER_STATUS.DEACTIVATED) {
    await requireCanLeaveRole(viewer, person, 'deactivate the account');
    person.status = USER_STATUS.DEACTIVATED;
    person.deactivatedAt = new Date();
    await person.save();
    // Log the person out everywhere now (authenticate() would refuse them anyway).
    await deleteUserSessions(person._id);
  } else {
    person.status = USER_STATUS.ACTIVE;
    person.deactivatedAt = null;
    await person.save();
    // After the database change. A failed email is logged and never undoes the reactivation.
    sendEmail({ to: { email: person.email, name: person.name }, template: 'accountReactivated', data: { name: person.name, email: person.email } }).catch((error) =>
      logger.warn({ err: { message: error.message }, userId: String(person._id) }, 'Account reactivated email failed'),
    );
  }

  await recordAudit({
    actor: viewer,
    action: status === USER_STATUS.ACTIVE ? 'user.reactivate' : 'user.deactivate',
    target: { type: 'user', id: person._id },
    changes: { status: { from: before, to: status } },
    ctx,
  });
  return presentOne(person._id);
}

/**
 * DELETE /admin/users/:id
 * Deletes an account with no history. Takes the person out of every group, and
 * deletes their trainer rows (as a trainee), sessions, reset links and notifications, in one transaction.
 * 200: { id }   404: USER_NOT_FOUND   409: OWN_ACCOUNT, LAST_ADMIN, HAS_HISTORY (deactivate instead)
 */
async function deleteUser(viewer, userId, { ctx }) {
  const person = await requireUser(userId);
  // Your own account and the last admin stay (the same rules as a role change).
  await requireCanLeaveRole(viewer, person, 'delete the account');
  const reasons = await historyOf(person._id);
  if (reasons.length > 0) {
    throw conflict(
      'HAS_HISTORY',
      `${person.name} has history (${reasons.join(', ')}), so the account cannot be deleted. Deactivate it instead: the history stays and the person cannot log in.`,
    );
  }

  await mongoose.connection.transaction(async () => {
    await Group.updateMany({ memberIds: person._id }, { $pull: { memberIds: person._id } });
    await TrainerAssignment.deleteMany({ traineeId: person._id });
    // Without course assignments the path is empty (the mock drops it too).
    await LearningPath.deleteMany({ traineeId: person._id });
    await Session.deleteMany({ userId: person._id });
    await PasswordReset.deleteMany({ userId: person._id });
    // Their notifications are messages to them, not history.
    await Notification.deleteMany({ userId: person._id });
    await User.deleteOne({ _id: person._id });
  });

  // The audit row keeps who was deleted: the account itself is gone.
  await recordAudit({
    actor: viewer,
    action: 'user.delete',
    target: { type: 'user', id: person._id },
    changes: { email: person.email, role: person.role, employeeId: person.employeeId },
    ctx,
  });
  return { id: idOf(person) };
}

// ---------- Pickers ----------

/** One person in the short form of a picker: id, name, job title and department. */
const toOption = (person) => ({ id: idOf(person), name: person.name, jobTitle: person.jobTitle, department: nameRef(person.departmentId) });

/** The active users of one role, A to Z, with their department. */
const activeOfRole = (role) =>
  User.find({ role, status: USER_STATUS.ACTIVE }).populate({ path: 'departmentId', select: 'name' }).collation({ locale: 'en' }).sort({ name: 1 });

/**
 * GET /users?role=trainer   (managers and admins)
 * 200: { items: [{ id, name, jobTitle, department, traineeCount }], total }
 * traineeCount counts every trainee who points to the trainer (the mock counts every status).
 */
// ---------- Create an account without an invite ----------

/**
 * POST /admin/users → 201 user (the admin table's shape). Admin only.
 *
 * The admin types the person's details and a password; the account is active at once and the
 * person logs in with that email and password. The same role rules as an invite: a trainee needs
 * an active manager; only a trainee has a trainer; the department must exist.
 *
 * ONE TRANSACTION: the user, the first trainer assignment, and the end of any pending invite for
 * the same email (the account replaces it), or nothing at all. The password is hashed with bcrypt
 * before the transaction and is never logged, saved in the audit log or sent by email.
 */
async function createAccount(viewer, { password, ...input }, { ctx }) {
  const values = resolveValues(viewer, input);
  await checkReferences(values);

  // The account's own email must not be part of its password (the same rule as accept and reset).
  const weak = weakPasswordProblem(password, { email: values.email });
  if (weak) throw invalid('password', weak);
  if (await User.exists({ email: values.email })) throw conflict('USER_EXISTS', 'A person with this email already has an account.', 'email');

  const passwordHash = await hashPassword(password);
  const now = new Date();
  let user;
  try {
    await mongoose.connection.transaction(async () => {
      user = await User.create({
        name: values.name,
        email: values.email,
        passwordHash,
        role: values.role,
        departmentId: values.departmentId,
        jobTitle: values.jobTitle,
        employeeId: await Counter.nextEmployeeId(),
        managerId: values.managerId,
        trainerId: values.trainerId,
      });
      if (values.trainerId) {
        await TrainerAssignment.create({ traineeId: user._id, trainerId: values.trainerId, assignedById: viewer._id, assignedAt: now });
      }
      // A pending invite for this email cannot be used any more: the person has an account now.
      await Invitation.updateMany({ email: values.email, status: INVITE_STATUS.PENDING }, { $set: { status: INVITE_STATUS.REVOKED, revokedAt: now } });
    });
  } catch (error) {
    // Two requests for the same email at the same moment: the unique index stops the second.
    if (error.code === 11000 && error.keyPattern?.email) throw conflict('USER_EXISTS', 'A person with this email already has an account.', 'email');
    throw error;
  }

  await recordAudit({ actor: viewer, action: 'user.create', target: { type: 'user', id: user._id }, changes: { email: user.email, role: user.role }, ctx });

  // A short "your account is ready" email, after the commit. It never contains the password.
  // A failure is logged; the account stays (the admin gives the person the login anyway).
  sendEmail({ to: { email: user.email, name: user.name }, template: 'accountCreatedByAdmin', data: { name: user.name, email: user.email, adminName: viewer.name } }).catch((error) =>
    logger.warn({ err: { message: error.message }, userId: String(user._id) }, 'Account created email failed'),
  );

  return presentOne(user._id);
}

async function listTrainerOptions() {
  const trainers = await activeOfRole(ROLES.TRAINER);
  const rows = await User.aggregate([
    { $match: { trainerId: { $in: trainers.map((trainer) => trainer._id) } } },
    { $group: { _id: '$trainerId', count: { $sum: 1 } } },
  ]);
  const counts = new Map(rows.map((row) => [String(row._id), row.count]));
  const items = trainers.map((trainer) => ({ ...toOption(trainer), traineeCount: counts.get(String(trainer._id)) ?? 0 }));
  return { items, total: items.length };
}

/** GET /users?role=manager   (admins: the invite and edit forms)   200: { items: [{ id, name, jobTitle, department }], total } */
async function listManagerOptions() {
  const items = (await activeOfRole(ROLES.MANAGER)).map(toOption);
  return { items, total: items.length };
}

module.exports = { listUsers, createAccount, updateUser, setUserStatus, deleteUser, listTrainerOptions, listManagerOptions, historyOf, escapeRegex };
