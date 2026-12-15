// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/*
 * Learning paths through the API (Phase 9; backend Phase 6).
 * Every trainee has one path: the ordered list of all their courses. A course assigned in another
 * way (Add Course, a group) goes to the end. A course opens after the course before it (the default),
 * at once, or after chosen courses. Staff edit a draft, then publish it. The server decides who may
 * see and change a path (403, 404).
 *
 *   GET    /api/learning-paths?search=            listPaths({ search })      staff: the paths of the trainees they manage
 *   GET    /api/users/:id/learning-path           getTraineePath(id)         the editor view
 *   PUT    /api/users/:id/learning-path/draft     savePathDraft(id, values)  the editor view
 *   POST   /api/users/:id/learning-path/publish   publishPath(id)            the editor view
 *   DELETE /api/users/:id/learning-path/draft     discardPathDraft(id)       the editor view
 *   GET    /api/path-templates                    listPathTemplates()        { items }
 *   GET    /api/users/me/learning-path            getMyPath()                the path state
 *
 * The editor view: { trainee: { id, name, jobTitle, trainer, manager },
 *   path: { name, description, goals, publishedAt, updatedAt, updatedBy }, entries, draft (or null),
 *   state (the path state), permissions: { canEdit } }. Entry dates are "YYYY-MM-DD".
 * The path state: { name, description, goals: [text], publishedAt, items, current, completedCount, total }.
 *   Each item: entryId, position, state (completed | current | open | locked), lockedBy, prerequisites,
 *   course, enrollment, priority, instructions, source, groupName.
 *
 * A save that lost a race with another change answers 409 PATH_CHANGED: load the path again, then repeat.
 */

/**
 * The path body the server accepts. The server refuses unknown fields,
 * so each entry keeps only its own fields (no course or enrollment views).
 */
function toPathBody(values) {
  return {
    name: values.name,
    description: values.description ?? '',
    goals: values.goals ?? '',
    entries: (values.entries ?? []).map((entry) => ({
      // An empty id means a new entry.
      id: entry.id ?? '',
      courseId: entry.courseId,
      priority: entry.priority ?? 'normal',
      // Dates are "YYYY-MM-DD" or empty.
      startDate: entry.startDate ?? '',
      dueDate: entry.dueDate ?? '',
      instructions: entry.instructions ?? '',
      unlock: entry.unlock ?? 'previous',
      prerequisiteCourseIds: entry.prerequisiteCourseIds ?? [],
    })),
  };
}

/**
 * GET /api/users/:id/learning-path
 * 200: the editor view   403: FORBIDDEN (not your trainee)   404: USER_NOT_FOUND
 */
export function getTraineePath(traineeId) {
  // The published path, the draft and the live state.
  return api.get(`/users/${traineeId}/learning-path`);
}

/**
 * PUT /api/users/:id/learning-path/draft
 * Body: { name, description, goals, entries: [{ id, courseId, priority, startDate, dueDate, instructions, unlock, prerequisiteCourseIds }] }
 * 200: the editor view. A changed group entry is marked "customized".
 * 404: COURSE_NOT_FOUND
 * 409: COURSE_NOT_PUBLISHED, DUPLICATE_COURSE, ENTRY_IN_PROGRESS (a started course stays), PATH_CHANGED
 * 422: VALIDATION_ERROR with the field (for example "entries.2.dueDate")
 */
export function savePathDraft(traineeId, values) {
  // The trainee does not see the draft until it is published.
  return api.put(`/users/${traineeId}/learning-path/draft`, toPathBody(values));
}

/**
 * POST /api/users/:id/learning-path/publish
 * 200: the editor view. New courses are assigned, never-started removed courses are unassigned,
 *      changed dates and notes update the enrollments.
 * 409: NO_CHANGES (no draft), PATH_CHANGED, COURSE_NOT_PUBLISHED
 */
export function publishPath(traineeId) {
  // The draft becomes the trainee's path.
  return api.post(`/users/${traineeId}/learning-path/publish`);
}

/**
 * DELETE /api/users/:id/learning-path/draft
 * 200: the editor view without the draft   409: NO_CHANGES
 */
export function discardPathDraft(traineeId) {
  // Drop the draft; the published path stays.
  return api.delete(`/users/${traineeId}/learning-path/draft`);
}

/**
 * GET /api/learning-paths?search=
 * 200: { items: [{ trainee: { id, name, jobTitle }, name, courseCount, completedCount, current, hasDraft, updatedAt, publishedAt }] }
 */
export function listPaths({ search = '' } = {}) {
  // An empty search is left out of the address.
  return api.get('/learning-paths', { query: { search: search.trim() } });
}

/**
 * GET /api/path-templates
 * 200: { items: [{ id, name, summary, plannedTitles, courseIds, courses: [{ id, title }] }] }
 *      courses: only the published courses of the track.
 */
export function listPathTemplates() {
  // The career tracks as path templates.
  return api.get('/path-templates');
}

/**
 * GET /api/users/me/learning-path
 * 200: the caller's own path state, top to bottom.
 */
export function getMyPath() {
  // The trainee's own path.
  return api.get('/users/me/learning-path');
}
