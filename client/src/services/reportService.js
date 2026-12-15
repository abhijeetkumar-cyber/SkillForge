// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/*
 * Reports through the API (Phase 9; backend Phase 8). The server makes every number.
 *   GET /api/reports?departmentId=&trainerId=&courseId=&status=   getReports(filters)
 * Tables only (no charts). The page can download each table as a CSV file.
 * Scope: an admin sees every trainee, a manager their team, a trainer their trainees.
 */

/**
 * GET /api/reports?departmentId=&trainerId=&courseId=&status=
 * 200: {
 *   totals: { trainees, assigned, completed, completionPercent, overdue, fallingBehind, pendingReviews },
 *   trainees:    [{ id, name, department, trainer, manager, totalCourses, completedCourses, overdueCourses, progressPercent, pendingReviews, status, statusLabel, lastActivityAt }],
 *   courses:     [{ id, title, assigned, completed, inProgress, notStarted, overdue, completionPercent, averageScore }],
 *   departments: [{ id, name, trainees, assigned, completed, overdue, completionPercent }],
 *   trainers:    [{ id, name, trainees, fallingBehind, pendingReviews, completionPercent }],
 *   filters:     { departments, trainers, courses, statuses }
 * }
 * 403: FORBIDDEN (trainees)   422: VALIDATION_ERROR (an unknown status)
 */
export function getReports({ departmentId = '', trainerId = '', courseId = '', status = '' } = {}) {
  // Empty filters are left out of the address.
  return api.get('/reports', { query: { departmentId, trainerId, courseId, status } });
}
