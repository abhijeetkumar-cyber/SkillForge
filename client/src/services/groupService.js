// The course statuses and the role values.
import { COURSE_STATUS } from '@/constants/courses';
import { ROLES } from '@/constants/roles';
// The tables.
import { courses } from '@/data/courses';
import { departments } from '@/data/departments';
import { saveEnrollments } from '@/data/enrollments';
import { groups, saveGroups } from '@/data/groups';
import { saveTrainingPaths } from '@/data/trainingPaths';
import { users } from '@/data/users';
// wait() imitates network time.
import { wait } from '@/lib/wait';
// The schemas.
import { groupAssignSchema, groupSchema } from '@/schemas/groupSchemas';
import { UNLOCK_MODES } from '@/schemas/pathSchemas';
// The role rules.
import { canAssignCourse, isTrainee, requireRole } from '@/services/accessRules';
// The error every service throws.
import { ApiError } from '@/services/apiError';
// Enrollment rows.
import { addEnrollmentRow, endOfDayIso, enrollmentFor, startOfDayIso } from '@/services/enrollmentRows';
// The logged-in user of this "request".
import { requireRequestUser } from '@/services/mockSession';
// The public enrollment shape.
import { toPublicEnrollment } from '@/services/profileService';
// The trainee's learning path.
import { ensurePath } from '@/services/trainingPathService';
// Check a body with a schema, or throw 422.
import { parseBody } from '@/services/validate';

/*
 * Mock of the groups API (Phase 2: Express + Prisma).
 *   GET   /api/groups?status=&search=          listGroups()
 *   GET   /api/groups/:id                      getGroup(id)
 *   POST  /api/groups                          createGroup({ name, description, memberIds })
 *   PATCH /api/groups/:id                      updateGroup(id, { name, description, memberIds })
 *   POST  /api/groups/:id/archive | /restore   setGroupStatus(id, 'archived' | 'active')
 *   POST  /api/groups/:id/assignments          assignCoursesToGroup(id, { courses, priority, traineeIds })
 *
 * Trainers and managers make groups of the trainees they manage; admins see and change all groups.
 * A group assignment adds each course to the end of each member's learning path, marked "From group".
 * A member who already has a course keeps their own entry (nothing is overwritten).
 */

const LATENCY_MS = 300;

/** Staff only. */
function requireStaff(viewer) {
  requireRole(viewer, [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only staff manage groups.');
}

/** The group the viewer may see and change: their own, or any for an admin. 404 otherwise. */
function requireGroup(viewer, groupId) {
  const group = groups.find((candidate) => candidate.id === groupId);
  if (!group || (viewer.role !== ROLES.ADMIN && group.ownerId !== viewer.id)) throw new ApiError({ status: 404, code: 'GROUP_NOT_FOUND', message: 'This group does not exist, or it is not yours.' });
  return group;
}

/** 422 unless every member is a trainee the viewer manages. */
function requireMembers(viewer, memberIds) {
  const unique = [...new Set(memberIds)];
  for (const id of unique) {
    const person = users.find((candidate) => candidate.id === id);
    if (!person || !isTrainee(person) || !canAssignCourse(viewer, person)) {
      throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'A group can only have trainees that you manage.', field: 'memberIds' });
    }
  }
  return unique;
}

/** 409 when another group of the same owner has this name. */
function requireFreeName(ownerId, name, exceptId = null) {
  const key = name.trim().toLowerCase();
  if (groups.some((group) => group.ownerId === ownerId && group.id !== exceptId && group.name.trim().toLowerCase() === key)) {
    throw new ApiError({ status: 409, code: 'GROUP_EXISTS', message: 'You already have a group with this name.', field: 'name' });
  }
}

/** The name of a person as { id, name }, or null. */
function personRef(userId) {
  const person = users.find((candidate) => candidate.id === userId);
  return person ? { id: person.id, name: person.name } : null;
}

/** A group in a list. */
function toListItem(group) {
  const courseIds = new Set();
  // The courses this group assigned (from the members' enrollments).
  for (const memberId of group.memberIds) for (const course of courses) if (enrollmentFor(memberId, course.id)?.groupId === group.id) courseIds.add(course.id);
  return {
    id: group.id,
    name: group.name,
    description: group.description,
    status: group.status,
    owner: personRef(group.ownerId),
    memberCount: group.memberIds.length,
    courseCount: courseIds.size,
    createdAt: group.createdAt,
    updatedAt: group.updatedAt,
  };
}

/** GET /api/groups?status=active|archived&search=  200: { items } */
export async function listGroups({ status = 'active', search = '' } = {}) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireStaff(viewer);
  const text = search.trim().toLowerCase();
  const items = groups
    .filter((group) => viewer.role === ROLES.ADMIN || group.ownerId === viewer.id)
    .filter((group) => !status || group.status === status)
    .filter((group) => !text || group.name.toLowerCase().includes(text))
    .map(toListItem)
    .sort((a, b) => a.name.localeCompare(b.name));
  return { items };
}

/**
 * GET /api/groups/:id
 * 200: { group, members: [{ id, name, employeeId, jobTitle, department, progressPercent, courseCount }],
 *        courses: [{ id, title, assignedCount, completedCount }], permissions }
 */
export async function getGroup(groupId) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireStaff(viewer);
  const group = requireGroup(viewer, groupId);
  const now = new Date();
  const members = group.memberIds
    .map((id) => users.find((person) => person.id === id))
    .filter(Boolean)
    .map((person) => {
      const department = departments.find((row) => row.id === person.departmentId);
      const groupRows = courses.map((course) => enrollmentFor(person.id, course.id)).filter((row) => row?.groupId === group.id);
      const views = groupRows.map((row) => toPublicEnrollment(row, now));
      return {
        id: person.id,
        name: person.name,
        employeeId: person.employeeId ?? null,
        jobTitle: person.jobTitle,
        department: department ? { id: department.id, name: department.name } : null,
        accountStatus: person.status,
        groupCourseCount: views.length,
        groupCompletedCount: views.filter((view) => view.status === 'completed').length,
        progressPercent: views.length === 0 ? 0 : Math.round(views.reduce((sum, view) => sum + view.progressPercent, 0) / views.length),
      };
    });
  const assigned = courses
    .map((course) => {
      const rows = group.memberIds.map((id) => enrollmentFor(id, course.id)).filter((row) => row?.groupId === group.id);
      return { id: course.id, title: course.title, assignedCount: rows.length, completedCount: rows.filter((row) => row.completedAt).length };
    })
    .filter((course) => course.assignedCount > 0);
  return {
    group: toListItem(group),
    members,
    courses: assigned,
    permissions: { canEdit: group.status === 'active', canArchive: group.status === 'active', canRestore: group.status === 'archived', canAssign: group.status === 'active' && members.length > 0 },
  };
}

/** POST /api/groups  Body: groupSchema  201: the group   409: GROUP_EXISTS   422 */
export async function createGroup(input) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireStaff(viewer);
  const values = parseBody(groupSchema, input);
  requireFreeName(viewer.id, values.name);
  const now = new Date().toISOString();
  const group = { id: `grp_${crypto.randomUUID().slice(0, 12)}`, name: values.name, description: values.description, ownerId: viewer.id, memberIds: requireMembers(viewer, values.memberIds), status: 'active', createdAt: now, updatedAt: now, archivedAt: null };
  groups.push(group);
  saveGroups();
  return toListItem(group);
}

/**
 * PATCH /api/groups/:id  Body: groupSchema
 * A member who leaves keeps the courses the group gave them (their progress stays).
 */
export async function updateGroup(groupId, input) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireStaff(viewer);
  const group = requireGroup(viewer, groupId);
  if (group.status !== 'active') throw new ApiError({ status: 409, code: 'GROUP_ARCHIVED', message: 'Restore the group before you change it.' });
  const values = parseBody(groupSchema, input);
  requireFreeName(group.ownerId, values.name, group.id);
  // Members the viewer does not manage (an admin's change of a trainer's group) are checked against the viewer.
  group.memberIds = requireMembers(viewer, values.memberIds);
  group.name = values.name;
  group.description = values.description;
  group.updatedAt = new Date().toISOString();
  saveGroups();
  return toListItem(group);
}

/** POST /api/groups/:id/archive or /restore  Body: { status }  The members keep their courses. */
export async function setGroupStatus(groupId, status) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireStaff(viewer);
  const group = requireGroup(viewer, groupId);
  if (!['active', 'archived'].includes(status)) throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Choose active or archived.', field: 'status' });
  group.status = status;
  group.archivedAt = status === 'archived' ? new Date().toISOString() : null;
  group.updatedAt = new Date().toISOString();
  saveGroups();
  return toListItem(group);
}

/**
 * POST /api/groups/:id/assignments  Body: groupAssignSchema
 * Each chosen member gets each course (in the chosen order) at the end of their path, marked "From group".
 * A member who already has the course is skipped with the reason: their own entry stays as it is.
 * 201: { assigned: [{ trainee, course }], skipped: [{ trainee, course, reason }] }
 */
export async function assignCoursesToGroup(groupId, input) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireStaff(viewer);
  const group = requireGroup(viewer, groupId);
  if (group.status !== 'active') throw new ApiError({ status: 409, code: 'GROUP_ARCHIVED', message: 'An archived group cannot get courses.' });
  const values = parseBody(groupAssignSchema, input);
  // Each course must exist and be published, and appear once.
  const chosen = [];
  values.courses.forEach((item, index) => {
    const course = courses.find((candidate) => candidate.id === item.courseId);
    if (!course) throw new ApiError({ status: 404, code: 'COURSE_NOT_FOUND', message: 'A chosen course does not exist.', field: `courses.${index}.courseId` });
    if (course.status !== COURSE_STATUS.PUBLISHED) throw new ApiError({ status: 409, code: 'COURSE_NOT_PUBLISHED', message: `“${course.title}” is not published.`, field: `courses.${index}.courseId` });
    if (chosen.some((other) => other.course.id === course.id)) throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: `“${course.title}” is chosen twice.`, field: `courses.${index}.courseId` });
    chosen.push({ course, item });
  });
  const now = new Date();
  const assigned = [];
  const skipped = [];
  for (const traineeId of new Set(values.traineeIds)) {
    const person = users.find((candidate) => candidate.id === traineeId);
    if (!person || !group.memberIds.includes(traineeId)) {
      skipped.push({ trainee: { id: traineeId, name: person?.name ?? 'Unknown' }, course: null, reason: 'Not in this group' });
      continue;
    }
    if (person.status !== 'active' || !canAssignCourse(viewer, person)) {
      skipped.push({ trainee: { id: person.id, name: person.name }, course: null, reason: person.status !== 'active' ? 'Account deactivated' : 'Not your trainee' });
      continue;
    }
    const path = ensurePath(person);
    for (const { course, item } of chosen) {
      const existing = enrollmentFor(person.id, course.id);
      if (existing) {
        skipped.push({ trainee: { id: person.id, name: person.name }, course: { id: course.id, title: course.title }, reason: existing.completedAt ? 'Already completed' : 'Already has this course (their own entry stays)' });
        continue;
      }
      const values2 = { startDate: item.startDate, dueDate: item.dueDate, priority: values.priority, instructions: item.instructions };
      addEnrollmentRow(viewer, person.id, course, values2, now, group.id);
      const entry = {
        id: `pth_${crypto.randomUUID().slice(0, 12)}`,
        courseId: course.id,
        priority: values.priority,
        startDate: startOfDayIso(item.startDate),
        dueDate: endOfDayIso(item.dueDate),
        instructions: item.instructions,
        unlock: UNLOCK_MODES.PREVIOUS,
        prerequisiteCourseIds: [],
        source: { type: 'group', groupId: group.id },
        customized: false,
        addedAt: now.toISOString(),
      };
      path.entries.push(entry);
      if (path.draft) path.draft.entries.push({ ...entry, startDate: item.startDate, dueDate: item.dueDate });
      assigned.push({ trainee: { id: person.id, name: person.name }, course: { id: course.id, title: course.title } });
    }
  }
  if (assigned.length > 0) {
    saveEnrollments();
    saveTrainingPaths();
  }
  group.updatedAt = now.toISOString();
  saveGroups();
  return { assigned, skipped };
}
