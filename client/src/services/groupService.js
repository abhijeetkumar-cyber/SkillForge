// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';
// The error the services throw, shaped like the API error body.
import { ApiError } from '@/services/apiError';

/*
 * Groups through the API (Phase 9; backend Phases 3 and 6).
 * Trainers and managers make groups of the trainees they manage; admins see and change all groups.
 * Another person's group answers 404 GROUP_NOT_FOUND (the server decides).
 * A group assignment adds each course to the end of each member's learning path, marked "From group".
 * A member who already has a course keeps their own entry (nothing is overwritten).
 *
 *   GET   /api/groups?status=&search=          listGroups({ status, search })     { items: [group] }
 *   GET   /api/groups/:id                      getGroup(id)                       { group, members, courses, permissions }
 *   POST  /api/groups                          createGroup({ name, description, memberIds })            201 the group
 *   PATCH /api/groups/:id                      updateGroup(id, { name, description, memberIds })        the group
 *   POST  /api/groups/:id/archive | /restore   setGroupStatus(id, 'archived' | 'active')                the group
 *   POST  /api/groups/:id/assignments          assignCoursesToGroup(id, { courses, priority, traineeIds })   201 { assigned, skipped }
 *
 * The group: { id, name, description, status (active | archived), owner, memberCount, courseCount, createdAt, updatedAt }.
 */

/** The group body the server accepts (it refuses unknown fields). */
function toGroupBody({ name, description, memberIds }) {
  return { name, description: description ?? '', memberIds: memberIds ?? [] };
}

/**
 * GET /api/groups?status=active|archived&search=
 * 200: { items: [group] }, A to Z. No status: the active groups.
 */
export function listGroups({ status = 'active', search = '' } = {}) {
  // Empty values are left out; the server then lists the active groups.
  return api.get('/groups', { query: { status, search: search.trim() } });
}

/**
 * GET /api/groups/:id
 * 200: { group, members: [{ id, name, employeeId, jobTitle, department, accountStatus, groupCourseCount,
 *        groupCompletedCount, progressPercent }], courses: [{ id, title, assignedCount, completedCount }],
 *        permissions: { canEdit, canArchive, canRestore, canAssign } }
 * 404: GROUP_NOT_FOUND
 */
export function getGroup(groupId) {
  // One group with its members and courses.
  return api.get(`/groups/${groupId}`);
}

/**
 * POST /api/groups
 * Body: { name, description, memberIds }
 * 201: the group (the caller owns it)
 * 409: GROUP_EXISTS (field "name")   422: VALIDATION_ERROR (for example "memberIds")
 */
export function createGroup(input) {
  // Make a new group.
  return api.post('/groups', toGroupBody(input));
}

/**
 * PATCH /api/groups/:id
 * Body: { name, description, memberIds } (the whole member list)
 * 200: the group. A member who leaves keeps the courses the group gave them.
 * 409: GROUP_ARCHIVED, GROUP_EXISTS   422: VALIDATION_ERROR
 */
export function updateGroup(groupId, input) {
  // Change the name, the description or the members.
  return api.patch(`/groups/${groupId}`, toGroupBody(input));
}

/**
 * POST /api/groups/:id/archive or POST /api/groups/:id/restore
 * 200: the group with the new status. The members keep their courses.
 */
export function setGroupStatus(groupId, status) {
  // "archived" archives the group; "active" restores it.
  if (status === 'archived') return api.post(`/groups/${groupId}/archive`);
  if (status === 'active') return api.post(`/groups/${groupId}/restore`);
  // Any other value is a mistake in the caller.
  return Promise.reject(new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Choose active or archived.', field: 'status' }));
}

/**
 * POST /api/groups/:id/assignments
 * Body: { courses: [{ courseId, startDate, dueDate, instructions }], priority, traineeIds }
 * 201: { assigned: [{ trainee, course }], skipped: [{ trainee, course, reason }] }
 * 404: GROUP_NOT_FOUND, COURSE_NOT_FOUND   409: GROUP_ARCHIVED, COURSE_NOT_PUBLISHED   422 (a course chosen twice)
 */
export function assignCoursesToGroup(groupId, { courses = [], priority = 'normal', traineeIds = [] } = {}) {
  // Each course keeps only the fields the server knows; dates are "YYYY-MM-DD" or empty.
  const body = {
    courses: courses.map((item) => ({ courseId: item.courseId, startDate: item.startDate ?? '', dueDate: item.dueDate ?? '', instructions: item.instructions ?? '' })),
    priority,
    traineeIds,
  };
  return api.post(`/groups/${groupId}/assignments`, body);
}
