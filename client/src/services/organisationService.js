// The role values and labels.
import { ROLE_LABELS, ROLES } from '@/constants/roles';
// The tables.
import { departments, saveDepartments } from '@/data/departments';
import { invites } from '@/data/invites';
import { users } from '@/data/users';
// wait() imitates network time.
import { wait } from '@/lib/wait';
// The department form schema (checked again here).
import { departmentSchema } from '@/schemas/adminSchemas';
// The role check.
import { requireRole } from '@/services/accessRules';
// The error every service throws.
import { ApiError } from '@/services/apiError';
// The logged-in user of this "request", or a 401 error.
import { requireRequestUser } from '@/services/mockSession';
// How many library resources are only for one department.
import { countResourcesForDepartment } from '@/services/resourceService';
// Check a body with a schema, or throw 422.
import { parseBody } from '@/services/validate';

/*
 * Mock of the organisation API (Phase 2: Express + Prisma). Admins only.
 *   GET    /api/admin/departments          listDepartmentDetails()
 *   POST   /api/admin/departments          createDepartment(values)
 *   PATCH  /api/admin/departments/:id      updateDepartment(id, values)
 *   DELETE /api/admin/departments/:id      deleteDepartment(id)   (only when nothing uses it)
 *   GET    /api/admin/teams                listTeams()
 *   GET    /api/admin/roles                listRoles()
 *
 * A team is a manager and the people whose managerId points to them. The admin moves a person to
 * another team by changing the manager (adminUserService.updateUser).
 * Roles are fixed (they decide the code paths); this lists what each role may do.
 */

// Fake network time, in milliseconds.
const LATENCY_MS = 300;
const ADMIN_ONLY = 'Only an admin can manage the organisation.';

// What each role may do, in plain words (the rules themselves are in the services).
const ROLE_PERMISSIONS = Object.freeze({
  [ROLES.EMPLOYEE]: [
    'Takes the courses assigned to them, in order on the course ladder',
    'Hands in assignments and practical tasks for review',
    'Opens the resources added for them and the shared library',
  ],
  [ROLES.MANAGER]: [
    'Sees the trainees of their team and their progress',
    'Assigns published courses and adds PDFs to a team member',
    'Chooses the trainer of each trainee in the team',
  ],
  [ROLES.TRAINER]: [
    'Creates, edits, publishes and archives their own courses',
    'Assigns published courses to their trainees',
    'Reviews submissions and gives marks and feedback',
  ],
  [ROLES.ADMIN]: [
    'Invites, edits, deactivates and reactivates users',
    'Manages departments, teams and roles',
    'Sees and archives every course; sees the whole platform',
  ],
});

/** The department with this id, or 404. */
function requireDepartment(id) {
  const department = departments.find((candidate) => candidate.id === id);
  if (!department) throw new ApiError({ status: 404, code: 'DEPARTMENT_NOT_FOUND', message: 'This department does not exist.' });
  return department;
}

/** 409 when another department has this name (case ignored). */
function requireUniqueName(name, exceptId = null) {
  if (departments.some((department) => department.id !== exceptId && department.name.toLowerCase() === name.toLowerCase())) {
    throw new ApiError({ status: 409, code: 'DEPARTMENT_EXISTS', message: 'A department with this name already exists.', field: 'name' });
  }
}

/** One department with its numbers. */
function toDepartmentDetails(department) {
  const people = users.filter((person) => person.departmentId === department.id && person.status === 'active');
  return {
    id: department.id,
    name: department.name,
    description: department.description ?? '',
    createdAt: department.createdAt ?? null,
    userCount: people.length,
    traineeCount: people.filter((person) => person.role === ROLES.EMPLOYEE).length,
    managers: people.filter((person) => person.role === ROLES.MANAGER).map((person) => ({ id: person.id, name: person.name })),
  };
}

/** GET /api/admin/departments  200: { items: [department with counts] }   403: FORBIDDEN */
export async function listDepartmentDetails() {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN], ADMIN_ONLY);
  return { items: departments.map(toDepartmentDetails).sort((a, b) => a.name.localeCompare(b.name)) };
}

/** POST /api/admin/departments  Body: { name, description }  201: department   409: DEPARTMENT_EXISTS   422 */
export async function createDepartment(input) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN], ADMIN_ONLY);
  const values = parseBody(departmentSchema, input);
  requireUniqueName(values.name);
  const department = { id: `dep_${crypto.randomUUID().slice(0, 8)}`, name: values.name, description: values.description, createdAt: new Date().toISOString() };
  departments.push(department);
  saveDepartments();
  return toDepartmentDetails(department);
}

/** PATCH /api/admin/departments/:id  Body: { name, description }  200: department   404   409: DEPARTMENT_EXISTS   422 */
export async function updateDepartment(id, input) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN], ADMIN_ONLY);
  const department = requireDepartment(id);
  const values = parseBody(departmentSchema, input);
  requireUniqueName(values.name, department.id);
  department.name = values.name;
  department.description = values.description;
  saveDepartments();
  return toDepartmentDetails(department);
}

/**
 * DELETE /api/admin/departments/:id
 * Only when no user (active or not), pending invite or library resource uses it.
 * 200: { id }   404   409: DEPARTMENT_IN_USE (the message says what uses it)
 */
export async function deleteDepartment(id) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN], ADMIN_ONLY);
  const department = requireDepartment(id);
  const userCount = users.filter((person) => person.departmentId === id).length;
  const inviteCount = invites.filter((invite) => invite.departmentId === id && !invite.acceptedAt).length;
  const resourceCount = countResourcesForDepartment(id);
  const uses = [userCount && `${userCount} user${userCount === 1 ? '' : 's'}`, inviteCount && `${inviteCount} invite${inviteCount === 1 ? '' : 's'}`, resourceCount && `${resourceCount} resource${resourceCount === 1 ? '' : 's'}`].filter(Boolean);
  if (uses.length > 0) {
    throw new ApiError({ status: 409, code: 'DEPARTMENT_IN_USE', message: `${department.name} is used by ${uses.join(', ')}. Move them first.` });
  }
  departments.splice(departments.indexOf(department), 1);
  saveDepartments();
  return { id };
}

/**
 * GET /api/admin/teams
 * 200: { items: [{ manager: { id, name, jobTitle, department }, members: [{ id, name, role, jobTitle, status }] }],
 *        unassigned: [people without a manager who are not admins or managers] }
 */
export async function listTeams() {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN], ADMIN_ONLY);
  const departmentName = (person) => departments.find((department) => department.id === person.departmentId)?.name ?? null;
  const member = (person) => ({ id: person.id, name: person.name, role: person.role, jobTitle: person.jobTitle, status: person.status, employeeId: person.employeeId ?? null });
  const items = users
    .filter((person) => person.role === ROLES.MANAGER)
    .map((manager) => ({
      manager: { id: manager.id, name: manager.name, jobTitle: manager.jobTitle, status: manager.status, department: departmentName(manager) },
      members: users.filter((person) => person.managerId === manager.id).map(member).sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => a.manager.name.localeCompare(b.manager.name));
  const unassigned = users.filter((person) => !person.managerId && (person.role === ROLES.EMPLOYEE || person.role === ROLES.TRAINER)).map(member);
  return { items, unassigned };
}

/** GET /api/admin/roles  200: { items: [{ id, label, userCount, permissions: [text] }] } */
export async function listRoles() {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN], ADMIN_ONLY);
  return {
    items: Object.values(ROLES).map((role) => ({
      id: role,
      label: ROLE_LABELS[role],
      userCount: users.filter((person) => person.role === role && person.status === 'active').length,
      permissions: ROLE_PERMISSIONS[role],
    })),
  };
}
