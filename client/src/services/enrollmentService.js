// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/*
 * Course assignments through the API (Phase 9; backend Phase 6).
 * Only an admin or the trainee's manager or trainer assigns courses; nobody enrolls themselves.
 * The server decides who may do what (401, 403, 404). Only published courses can be assigned,
 * and a course is never assigned twice. Each new course goes to the end of the trainee's path.
 *
 *   GET  /api/users/:userId/assignable-courses   listAssignableCourses(userId)
 *   POST /api/users/:userId/enrollments          assignCourse(userId, { courseId, startDate, dueDate, priority, instructions })
 *   GET  /api/assignable-trainees                listAssignableTrainees()
 *   POST /api/enrollments/bulk                   assignCourseToTrainees({ courseId, traineeIds, startDate, dueDate, priority, instructions })
 *   GET  /api/courses/:courseId/assignments      listCourseAssignments(courseId)
 *   GET  /api/assignments                        listAssignments({ search, courseId, groupId, status })
 *
 * Errors arrive as ApiError (status, code, message, field); the forms map `field`.
 */

/**
 * The assignment fields the server accepts. The server refuses unknown fields,
 * so the form's helper fields (like traineeIds on the one-trainee form) stay out.
 * Dates are "YYYY-MM-DD" or empty; the server checks "today or later".
 */
function assignmentFields({ courseId, startDate, dueDate, priority, instructions }) {
  return { courseId, startDate: startDate ?? '', dueDate: dueDate ?? '', priority: priority ?? 'normal', instructions: instructions ?? '' };
}

/**
 * GET /api/users/:userId/assignable-courses
 * 200:  { trainee: { id, name }, items: [{ id, title, description, level, levelLabel, categoryId, categoryLabel,
 *         lessonCount, durationMinutes, trainer, availability, reason }] }   availability: available | assigned | completed
 * 403:  FORBIDDEN (not your trainee)   404: USER_NOT_FOUND
 */
export function listAssignableCourses(userId) {
  // The published courses, each with its state for this trainee.
  return api.get(`/users/${userId}/assignable-courses`);
}

/**
 * POST /api/users/:userId/enrollments
 * Body: { courseId, startDate, dueDate, priority, instructions }
 * 201:  the enrollment ({ id, course, source, assignedBy, assignedAt, dueDate, status, progressPercent, ... })
 * 403:  FORBIDDEN   404: USER_NOT_FOUND, COURSE_NOT_FOUND
 * 409:  ALREADY_ASSIGNED, COURSE_COMPLETED, COURSE_NOT_PUBLISHED   422: VALIDATION_ERROR with the field
 */
export function assignCourse(userId, input) {
  // Send only the fields the server knows.
  return api.post(`/users/${userId}/enrollments`, assignmentFields(input));
}

/**
 * GET /api/assignable-trainees
 * 200: { items: [{ id, name, employeeId, jobTitle, department, managerId }], departments: [{ id, name, count }] }
 *      Only the active trainees the caller may assign courses to.
 * 403: FORBIDDEN (trainees)
 */
export function listAssignableTrainees() {
  // The trainees of the "Assign Course" and group forms.
  return api.get('/assignable-trainees');
}

/**
 * POST /api/enrollments/bulk
 * Body: { courseId, traineeIds, startDate, dueDate, priority, instructions }
 * 201: { course: { id, title }, assigned: [enrollment + trainee], skipped: [{ trainee: { id, name }, code, reason }] }
 *      Each trainee is assigned or skipped alone.
 * 404: COURSE_NOT_FOUND   409: COURSE_NOT_PUBLISHED, ALREADY_ASSIGNED   422: VALIDATION_ERROR
 */
export function assignCourseToTrainees(input) {
  // One course for several trainees.
  return api.post('/enrollments/bulk', { ...assignmentFields(input), traineeIds: input.traineeIds ?? [] });
}

/**
 * GET /api/courses/:courseId/assignments
 * 200: { course: { id, title, status }, items: [enrollment + trainee { id, name, employeeId, department, isTrainee }],
 *        summary: { total, notStarted, inProgress, completed, overdue, awaitingReview } }
 * 403: FORBIDDEN (trainees)   404: COURSE_NOT_FOUND
 */
export function listCourseAssignments(courseId) {
  // Who has the course, with their status.
  return api.get(`/courses/${courseId}/assignments`);
}

/**
 * GET /api/assignments?search=&courseId=&groupId=&status=
 * 200: { items: [{ id, trainee, course, assignedBy, assignedAt, startDate, dueDate, priority, source, sourceLabel,
 *        group, status, progressPercent, isOverdue, awaitingReview }], summary, filters: { courses, groups } }
 *      status: not-started | in-progress | completed | overdue, or empty for all.
 */
export function listAssignments({ search = '', courseId = '', groupId = '', status = '' } = {}) {
  // Empty filters are left out of the address.
  return api.get('/assignments', { query: { search: search.trim(), courseId, groupId, status } });
}
