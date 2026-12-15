// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/*
 * Profiles through the API (Phase 9; backend Phase 7). The server makes every training number
 * (status, overdue, progress, certificate status); pages only show them.
 *   GET /api/users/:userId/profile   getUserProfile(userId)
 *
 * Scope: everyone sees their own profile; an admin every profile; a manager their team;
 * a trainer their trainees. Any other person answers 404 (the same as "does not exist").
 * The people lists of the workspace come from workspaceService and supervisionService.
 */

/**
 * GET /api/users/:userId/profile
 * 200: { user: { id, name, jobTitle, role, employeeId, avatarUrl, department, email, createdAt, manager, trainer },
 *        summary: { total, completed, inProgress, notStarted, overdue, completionPercent, mandatory, learningMinutes, certificates },
 *        enrollments: [enrollment], certificates: [certificate],
 *        permissions: { isOwnProfile, canViewManagerProfile, canAssignTrainer, canAssignCourse } }
 * 401: UNAUTHENTICATED   404: USER_NOT_FOUND (also when the caller may not see this person)
 */
export function getUserProfile(userId) {
  // The page passes the logged-in user's own id on /profile.
  return api.get(`/users/${userId}/profile`);
}
