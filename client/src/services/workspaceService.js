// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/*
 * The management workspace through the API (Phase 9; backend Phases 3, 6 and 8).
 * The server makes every number and keeps the scope: an admin sees every trainee,
 * a manager their team, a trainer their trainees. Trainees get 403.
 *
 *   GET /api/workspace/overview            getWorkspaceOverview()            one shape per role
 *   GET /api/workspace/catalogue           listCatalogue({ search, categoryId })
 *   GET /api/workspace/staff?role=         listStaff(role)                   trainers: admin and manager; managers: admin
 *   GET /api/workspace/trainees/:userId    getTraineeWorkspaceInfo(userId)   the profile extras
 */

/**
 * GET /api/workspace/overview
 * 200: { role, counts, needsAttention: [trainee row], recentSubmissions: [{ id, trainee, course, status, attempt, submittedAt }],
 *        deadlines: [{ id, trainee, course, dueDate, isOverdue }] }
 *   admin:   counts { users, trainees, trainers, managers, courses, publishedCourses, activePaths, pendingInvites,
 *            completionPercent, overdue, pendingReviews, deactivated }
 *   manager: counts { trainees, trainers, activeCourses, behindSchedule, upcomingDeadlines, completedCourses, pendingAssessments }
 *   trainer: counts { trainees, groups, courses, publishedCourses, activePaths, pendingReviews }
 * 403: FORBIDDEN (trainees)
 */
export function getWorkspaceOverview() {
  // The overview of the caller's role.
  return api.get('/workspace/overview');
}

/**
 * GET /api/workspace/catalogue?search=&categoryId=
 * 200: { items: [{ id, title, description, categoryId, categoryLabel, level, durationMinutes, lessonCount, trainer,
 *        assignedCount, completedCount, permissions: { canAssign, canEdit } }], total, categories: [{ id, label }] }
 *      The counts cover the trainees in the caller's scope.
 * 403: FORBIDDEN (trainees)
 */
export function listCatalogue({ search = '', categoryId = '' } = {}) {
  // Empty filters are left out of the address.
  return api.get('/workspace/catalogue', { query: { search: String(search).trim(), categoryId } });
}

/**
 * GET /api/workspace/staff?role=trainer|manager
 * 200: { items, total }, A to Z.
 *   trainer rows: { id, name, email, jobTitle, department, status, traineeCount, myTraineeCount, courseCount, groupCount, pendingReviews }
 *   manager rows: { id, name, email, jobTitle, department, status, teamSize, traineeCount }
 * 403: FORBIDDEN (trainers, trainees; managers asking for the manager list)
 */
export function listStaff(role) {
  // Any role other than "manager" means the trainer list (the server does the same).
  return api.get('/workspace/staff', { query: { role } });
}

/**
 * GET /api/workspace/trainees/:userId
 * 200: { person: { id, role, status, trainerInstruction, trainerAssignedAt, trainerAssignedBy },
 *        groups: [{ id, name, status }],
 *        path: the path state, or null for staff,
 *        courses: [enrollment + sourceLabel, groupName, pathState, position] (in path order),
 *        permissions: { canAssignTrainer, canAssignCourse, canEditPath, canChangeResources } }
 * 403: FORBIDDEN (trainees)   404: USER_NOT_FOUND
 */
export function getTraineeWorkspaceInfo(userId) {
  // The parts of a trainee profile that the workspace adds.
  return api.get(`/workspace/trainees/${userId}`);
}
