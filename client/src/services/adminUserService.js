// The role values and labels.
import { ROLES } from '@/constants/roles';
// The tables.
import { certificates } from '@/data/certificates';
import { courses } from '@/data/courses';
import { departments } from '@/data/departments';
import { enrollments } from '@/data/enrollments';
import { groups, saveGroups } from '@/data/groups';
import { invites } from '@/data/invites';
import { submissions } from '@/data/submissions';
import { traineeResources } from '@/data/traineeResources';
import { saveTrainingPaths, trainingPaths } from '@/data/trainingPaths';
import { saveUsers, users } from '@/data/users';
// wait() imitates network time.
import { wait } from '@/lib/wait';
// The "Edit user" form schema (checked again here).
import { updateUserSchema } from '@/schemas/adminSchemas';
// The role check.
import { requireRole } from '@/services/accessRules';
// The error every service throws.
import { ApiError } from '@/services/apiError';
// The logged-in user of this "request", or a 401 error.
import { requireRequestUser } from '@/services/mockSession';
// The saved activity completions of a person (training history).
import { allCompletionsOf } from '@/services/activityProgressStore';
// Check a body with a schema, or throw 422.
import { parseBody } from '@/services/validate';

/*
 * Mock of the admin user API (Phase 2: Express + Prisma). Admins only.
 *   GET   /api/admin/users?search=&role=&departmentId=&status=   listUsers(filters)
 *   PATCH /api/admin/users/:id                                   updateUser(id, values)
 *   POST  /api/admin/users/:id/status                            setUserStatus(id, 'active' | 'deactivated')
 *   DELETE /api/admin/users/:id                                  deleteUser(id)   (only a person with no history)
 *
 * New people join through an invite (inviteService.createInvite): the admin fills in the same
 * details, and the person sets their own password. A person with any history (courses, work, a team,
 * trainees, own courses, groups, resources) is never deleted: the admin deactivates the account
 * (a deactivated person cannot log in, and the history stays). Only an account with no history at
 * all (for example, made by mistake) can be deleted.
 *
 * Rules that keep the teams whole:
 * - A manager who still has a team cannot change role or be deactivated (move the team first).
 * - A trainer who still has trainees cannot change role or be deactivated (give them a new trainer first).
 * - An admin cannot change their own role or deactivate themselves; the last active admin stays.
 */

// Fake network time, in milliseconds.
const LATENCY_MS = 350;
const ADMIN_ONLY = 'Only an admin can manage users.';

/** { id, name } of a user, or null. */
function refOf(userId) {
  const person = users.find((candidate) => candidate.id === userId);
  return person ? { id: person.id, name: person.name } : null;
}

/** Active people who report to this person (their team). */
function teamOf(person) {
  return users.filter((candidate) => candidate.managerId === person.id && candidate.status === 'active');
}

/** Active trainees who point to this trainer. */
function traineesOf(person) {
  return users.filter((candidate) => candidate.trainerId === person.id && candidate.status === 'active');
}

/**
 * The reasons why this person cannot be deleted (their history), as short phrases. Empty: safe to delete.
 * Every table that points to a user counts, active or not, so a delete never leaves a broken link.
 */
function historyOf(person) {
  const reasons = [];
  if (enrollments.some((row) => row.userId === person.id || row.assignedById === person.id)) reasons.push('course assignments');
  if (allCompletionsOf(person.id).length > 0) reasons.push('completed activities');
  if (submissions.some((row) => row.userId === person.id || row.reviewedById === person.id)) reasons.push('handed-in or reviewed work');
  if (certificates.some((row) => row.userId === person.id)) reasons.push('certificates');
  if (courses.some((row) => row.trainerId === person.id)) reasons.push('own courses');
  if (users.some((row) => row.managerId === person.id)) reasons.push('a team');
  if (users.some((row) => row.trainerId === person.id)) reasons.push('trainees');
  if (groups.some((row) => row.ownerId === person.id)) reasons.push('groups');
  if (traineeResources.some((row) => row.traineeId === person.id || row.addedById === person.id)) reasons.push('trainee resources');
  if (invites.some((row) => row.invitedById === person.id)) reasons.push('sent invites');
  return reasons;
}

/** One user as the admin's table shows it. */
function toAdminUser(person) {
  const department = departments.find((candidate) => candidate.id === person.departmentId);
  return {
    id: person.id,
    name: person.name,
    email: person.email,
    employeeId: person.employeeId ?? null,
    jobTitle: person.jobTitle,
    role: person.role,
    status: person.status,
    department: department ? { id: department.id, name: department.name } : null,
    manager: refOf(person.managerId),
    trainer: refOf(person.trainerId),
    // How many people report to a manager, and how many trainees a trainer has.
    teamSize: person.role === ROLES.MANAGER ? teamOf(person).length : null,
    traineeCount: person.role === ROLES.TRAINER ? traineesOf(person).length : null,
    // The joining date: when the account was made.
    createdAt: person.createdAt,
    // Delete only without history; otherwise the table offers "Deactivate".
    permissions: { canDelete: historyOf(person).length === 0 },
  };
}

/** The user with this id, or 404. */
function requireUser(userId) {
  const person = users.find((candidate) => candidate.id === userId);
  if (!person) throw new ApiError({ status: 404, code: 'USER_NOT_FOUND', message: 'This user does not exist.' });
  return person;
}

/** 409 when this person may not stop being a manager, a trainer or an admin. */
function requireCanLeaveRole(viewer, person, action) {
  if (person.role === ROLES.MANAGER && teamOf(person).length > 0) {
    throw new ApiError({ status: 409, code: 'HAS_TEAM', message: `${person.name} still manages ${teamOf(person).length} people. Give them another manager first, then ${action}.` });
  }
  if (person.role === ROLES.TRAINER && traineesOf(person).length > 0) {
    throw new ApiError({ status: 409, code: 'HAS_TRAINEES', message: `${person.name} still trains ${traineesOf(person).length} trainees. Give them another trainer first, then ${action}.` });
  }
  if (person.role === ROLES.ADMIN) {
    if (person.id === viewer.id) throw new ApiError({ status: 409, code: 'OWN_ACCOUNT', message: `You cannot ${action} for your own account.` });
    const admins = users.filter((candidate) => candidate.role === ROLES.ADMIN && candidate.status === 'active');
    if (admins.length <= 1) throw new ApiError({ status: 409, code: 'LAST_ADMIN', message: 'SkillForge needs at least one active admin.' });
  }
}

/**
 * GET /api/admin/users?search=&role=&departmentId=&status=
 * 200: { items: [user], total, counts: { active, deactivated } }   403: FORBIDDEN
 */
export async function listUsers(filters = {}) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN], ADMIN_ONLY);
  const search = String(filters.search ?? '').trim().toLowerCase();
  const items = users
    .filter((person) => !filters.role || person.role === filters.role)
    .filter((person) => !filters.departmentId || person.departmentId === filters.departmentId)
    .filter((person) => !filters.status || person.status === filters.status)
    .filter((person) => !search || [person.name, person.email, person.employeeId ?? '', person.jobTitle].some((text) => text.toLowerCase().includes(search)))
    .map(toAdminUser)
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    items,
    total: items.length,
    counts: { active: users.filter((person) => person.status === 'active').length, deactivated: users.filter((person) => person.status !== 'active').length },
  };
}

/**
 * PATCH /api/admin/users/:id  Body: { name, jobTitle, employeeId, role, departmentId, managerId, trainerId }
 * 200: user   404: USER_NOT_FOUND
 * 409: EMPLOYEE_ID_EXISTS, HAS_TEAM, HAS_TRAINEES, OWN_ACCOUNT, LAST_ADMIN
 * 422: VALIDATION_ERROR (unknown department; manager not an active manager; trainer not an active trainer)
 */
export async function updateUser(userId, input) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN], ADMIN_ONLY);
  const person = requireUser(userId);
  const values = parseBody(updateUserSchema, input);
  const invalid = (field, message) => new ApiError({ status: 422, code: 'VALIDATION_ERROR', message, field });
  if (!departments.some((department) => department.id === values.departmentId)) throw invalid('departmentId', 'Choose a department from the list.');
  if (values.managerId) {
    const manager = users.find((candidate) => candidate.id === values.managerId);
    if (!manager || manager.role !== ROLES.MANAGER || manager.status !== 'active' || manager.id === person.id) throw invalid('managerId', 'Choose an active manager from the list.');
  }
  // Only trainees have a trainer.
  const trainerId = values.role === ROLES.EMPLOYEE ? values.trainerId : null;
  if (trainerId) {
    const trainer = users.find((candidate) => candidate.id === trainerId);
    if (!trainer || trainer.role !== ROLES.TRAINER || trainer.status !== 'active') throw invalid('trainerId', 'Choose an active trainer from the list.');
  }
  // One staff number per person.
  if (users.some((candidate) => candidate.id !== person.id && candidate.employeeId === values.employeeId)) {
    throw new ApiError({ status: 409, code: 'EMPLOYEE_ID_EXISTS', message: 'Another person has this employee ID.', field: 'employeeId' });
  }
  if (values.role !== person.role) requireCanLeaveRole(viewer, person, 'change the role');
  Object.assign(person, {
    name: values.name,
    jobTitle: values.jobTitle,
    employeeId: values.employeeId,
    role: values.role,
    departmentId: values.departmentId,
    managerId: values.managerId,
    trainerId,
  });
  saveUsers();
  return toAdminUser(person);
}

/**
 * POST /api/admin/users/:id/status  Body: { status: 'active' | 'deactivated' }
 * A deactivated person cannot log in; their history stays. Reactivating lets them log in again.
 * 200: user   404: USER_NOT_FOUND   409: HAS_TEAM, HAS_TRAINEES, OWN_ACCOUNT, LAST_ADMIN   422: VALIDATION_ERROR
 */
export async function setUserStatus(userId, status) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN], ADMIN_ONLY);
  const person = requireUser(userId);
  if (status !== 'active' && status !== 'deactivated') {
    throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Choose active or deactivated.', field: 'status' });
  }
  if (status === 'deactivated' && person.status === 'active') requireCanLeaveRole(viewer, person, 'deactivate the account');
  person.status = status;
  saveUsers();
  return toAdminUser(person);
}

/**
 * DELETE /api/admin/users/:id
 * Deletes an account with no history (see historyOf). Removes the person from groups and drops their empty path.
 * 200: { id }   404: USER_NOT_FOUND
 * 409: OWN_ACCOUNT, LAST_ADMIN, HAS_HISTORY (the message lists the history; deactivate instead)
 */
export async function deleteUser(userId) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN], ADMIN_ONLY);
  const person = requireUser(userId);
  // Your own account and the last admin stay (the same rules as a role change).
  requireCanLeaveRole(viewer, person, 'delete the account');
  // Any history: keep the record, deactivate instead.
  const reasons = historyOf(person);
  if (reasons.length > 0) {
    throw new ApiError({
      status: 409,
      code: 'HAS_HISTORY',
      message: `${person.name} has history (${reasons.join(', ')}), so the account cannot be deleted. Deactivate it instead: the history stays and the person cannot log in.`,
    });
  }
  // Take the person out of every group (a member only; owners have history).
  let groupsChanged = false;
  for (const group of groups) {
    if (group.memberIds.includes(person.id)) {
      group.memberIds = group.memberIds.filter((id) => id !== person.id);
      groupsChanged = true;
    }
  }
  if (groupsChanged) saveGroups();
  // Drop the person's path row (it has no started course, because there are no assignments).
  const pathIndex = trainingPaths.findIndex((row) => row.traineeId === person.id);
  if (pathIndex !== -1) {
    trainingPaths.splice(pathIndex, 1);
    saveTrainingPaths();
  }
  users.splice(users.indexOf(person), 1);
  saveUsers();
  return { id: person.id };
}
