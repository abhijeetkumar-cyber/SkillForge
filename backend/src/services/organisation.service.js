/**
 * The organisation (Phase 3): departments, teams and roles. The mock's
 * client/src/services/organisationService.js and departmentService.js, on MongoDB.
 *
 *   GET    /departments              every logged-in user (the short list for forms)
 *   GET    /admin/departments        admins: each department with its numbers
 *   POST   /admin/departments        admins
 *   PATCH  /admin/departments/:id    admins
 *   DELETE /admin/departments/:id    admins; only when nothing uses it
 *   GET    /admin/teams              admins: each manager and the people who report to them
 *   GET    /admin/roles              admins: the four fixed roles and what each may do
 *
 * A team is a manager and the people whose managerId points to them. The admin
 * moves a person to another team by changing the manager (PATCH /admin/users/:id).
 */

const mongoose = require('mongoose');
const { Department, User, Invitation } = require('../models');
const { ROLES, ROLE_LABELS, USER_STATUS, INVITE_STATUS } = require('../models/enums');
const { countResourcesForDepartment } = require('./resource.service');
const { ApiError } = require('../utils/ApiError');
const { recordAudit } = require('./audit.service');
const { idOf, iso } = require('./presenters');

// What each role may do: fixed text, the same as the mock (roles decide code paths, so they cannot be edited).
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

const departmentNotFound = () => new ApiError({ status: 404, code: 'DEPARTMENT_NOT_FOUND', message: 'This department does not exist.' });
const departmentExists = () =>
  new ApiError({ status: 409, code: 'DEPARTMENT_EXISTS', message: 'A department with this name already exists.', field: 'name' });

/** "1 user", "3 users". */
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** A–Z by name, the way people read it ("apple" before "Banana"). */
const byName = (a, b) => a.name.localeCompare(b.name);

/** The department with this id, or 404. */
async function requireDepartment(id) {
  const department = mongoose.isValidObjectId(id) ? await Department.findById(id) : null;
  if (!department) throw departmentNotFound();
  return department;
}

/**
 * Departments with their numbers (the mock's toDepartmentDetails()): active
 * people, active trainees, and the active managers. One query for all people.
 */
async function presentDepartments(departments) {
  const people = await User.find({ departmentId: mongoose.trusted({ $in: departments.map((d) => d._id) }), status: USER_STATUS.ACTIVE })
    .select('name role departmentId')
    .lean();
  return departments.map((department) => {
    const members = people.filter((person) => String(person.departmentId) === String(department._id));
    return {
      id: idOf(department),
      name: department.name,
      description: department.description ?? '',
      createdAt: iso(department.createdAt),
      userCount: members.length,
      traineeCount: members.filter((person) => person.role === ROLES.EMPLOYEE).length,
      managers: members.filter((person) => person.role === ROLES.MANAGER).map((person) => ({ id: idOf(person), name: person.name })),
    };
  });
}

/** Saves a department; a duplicate name (case ignored, by the unique index) becomes 409 DEPARTMENT_EXISTS. */
async function saveDepartment(department) {
  try {
    await department.save();
  } catch (error) {
    if (error.code === 11000) throw departmentExists();
    throw error;
  }
}

// ---------- Endpoints ----------

/** GET /departments → [{ id, name }] (A to Z). The mock answers a plain array here. */
async function listDepartments() {
  const departments = await Department.find().select('name').lean();
  return departments.map((department) => ({ id: idOf(department), name: department.name })).sort(byName);
}

/** GET /admin/departments → { items: [department with counts] } */
async function listDepartmentDetails() {
  const departments = await Department.find();
  return { items: (await presentDepartments(departments)).sort(byName) };
}

/** POST /admin/departments  Body: { name, description }  → 201 department   409 DEPARTMENT_EXISTS */
async function createDepartment(viewer, values, { ctx }) {
  const department = new Department({ name: values.name, description: values.description });
  await saveDepartment(department);
  await recordAudit({ actor: viewer, action: 'department.create', target: { type: 'department', id: department._id }, changes: { name: department.name }, ctx });
  const [item] = await presentDepartments([department]);
  return item;
}

/** PATCH /admin/departments/:id  Body: { name, description }  → 200 department   404   409 DEPARTMENT_EXISTS */
async function updateDepartment(viewer, id, values, { ctx }) {
  const department = await requireDepartment(id);
  const before = { name: department.name, description: department.description };
  department.name = values.name;
  department.description = values.description;
  await saveDepartment(department);
  await recordAudit({
    actor: viewer,
    action: 'department.update',
    target: { type: 'department', id: department._id },
    changes: { from: before, to: { name: department.name, description: department.description } },
    ctx,
  });
  const [item] = await presentDepartments([department]);
  return item;
}

/**
 * DELETE /admin/departments/:id
 * Only when no user (active or not) and no pending invite uses it. (Library
 * resources join this check in Phase 5, when they move to MongoDB.)
 * 200: { id }   404   409 DEPARTMENT_IN_USE (the message says what uses it)
 */
async function deleteDepartment(viewer, id, { ctx }) {
  const department = await requireDepartment(id);
  const [userCount, inviteCount, resourceCount] = await Promise.all([
    User.countDocuments({ departmentId: department._id }),
    Invitation.countDocuments({ departmentId: department._id, status: INVITE_STATUS.PENDING }),
    countResourcesForDepartment(department._id),
  ]);
  const uses = [userCount && plural(userCount, 'user'), inviteCount && plural(inviteCount, 'invite'), resourceCount && plural(resourceCount, 'resource')].filter(Boolean);
  if (uses.length > 0) {
    throw new ApiError({ status: 409, code: 'DEPARTMENT_IN_USE', message: `${department.name} is used by ${uses.join(', ')}. Move them first.` });
  }
  await Department.deleteOne({ _id: department._id });
  await recordAudit({ actor: viewer, action: 'department.delete', target: { type: 'department', id: department._id }, changes: { name: department.name }, ctx });
  return { id: idOf(department) };
}

/**
 * GET /admin/teams
 * 200: { items: [{ manager: { id, name, jobTitle, status, department }, members: [{ id, name, role, jobTitle, status, employeeId }] }],
 *        unassigned: [trainees and trainers without a manager] }
 * Every status counts (the mock lists deactivated people too, with their status).
 */
async function listTeams() {
  const [people, departments] = await Promise.all([
    User.find().select('name role jobTitle status employeeId managerId departmentId').lean(),
    Department.find().select('name').lean(),
  ]);
  const departmentName = (person) => departments.find((department) => String(department._id) === String(person.departmentId))?.name ?? null;
  const member = (person) => ({ id: idOf(person), name: person.name, role: person.role, jobTitle: person.jobTitle, status: person.status, employeeId: person.employeeId ?? null });

  const items = people
    .filter((person) => person.role === ROLES.MANAGER)
    .map((manager) => ({
      manager: { id: idOf(manager), name: manager.name, jobTitle: manager.jobTitle, status: manager.status, department: departmentName(manager) },
      members: people.filter((person) => String(person.managerId) === String(manager._id)).map(member).sort(byName),
    }))
    .sort((a, b) => byName(a.manager, b.manager));
  const unassigned = people.filter((person) => !person.managerId && (person.role === ROLES.EMPLOYEE || person.role === ROLES.TRAINER)).map(member);
  return { items, unassigned };
}

/** GET /admin/roles → { items: [{ id, label, userCount, permissions: [text] }] } (userCount: active people) */
async function listRoles() {
  const rows = await User.aggregate([{ $match: { status: USER_STATUS.ACTIVE } }, { $group: { _id: '$role', count: { $sum: 1 } } }]);
  const counts = new Map(rows.map((row) => [row._id, row.count]));
  return {
    items: Object.values(ROLES).map((role) => ({ id: role, label: ROLE_LABELS[role], userCount: counts.get(role) ?? 0, permissions: ROLE_PERMISSIONS[role] })),
  };
}

module.exports = { listDepartments, listDepartmentDetails, createDepartment, updateDepartment, deleteDepartment, listTeams, listRoles };
