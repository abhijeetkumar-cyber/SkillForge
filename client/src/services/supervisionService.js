// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/*
 * Supervision through the API (Phase 9; backend Phase 8). The server makes every number.
 *   GET /api/supervision?departmentId=&trainerId=&courseId=&status=&search=   getSupervision(filters)
 *   GET /api/users/:userId/activity                                             getTraineeActivity(userId)
 *
 * Who is in the list: a manager sees the trainees of their team, a trainer their trainees,
 * an admin every trainee. Trainees get 403. A person outside the caller's scope answers 404.
 *
 * The trainee row: { id, name, email, employeeId, jobTitle, accountStatus, department, manager, trainer,
 *   activeCourses, completedCourses, totalCourses, overdueCourses, progressPercent, pendingTasks, pendingReviews,
 *   status (falling-behind | learning | not-started | completed | no-courses), statusLabel, statusReason,
 *   lastActivityAt, currentCourse, pathCompleted, pathTotal }.
 */

/**
 * GET /api/supervision?departmentId=&trainerId=&courseId=&status=&search=
 * 200: { totals: { trainees, activelyLearning, fallingBehind, completed, pendingAssessments, upcomingDeadlines },
 *        items: [trainee row], upcomingDeadlines: [{ id, trainee, course, dueDate, progressPercent, isOverdue }],
 *        filters: { departments, trainers, courses } (the options of the filter menus) }
 *      The totals count the filtered list.
 * 403: FORBIDDEN (trainees)   422: VALIDATION_ERROR (an unknown status)
 */
export function getSupervision({ departmentId = '', trainerId = '', courseId = '', status = '', search = '' } = {}) {
  // Empty filters are left out of the address.
  return api.get('/supervision', { query: { departmentId, trainerId, courseId, status, search: String(search).trim() } });
}

/**
 * GET /api/users/:userId/activity
 * The trainee's history, newest first: courses assigned and completed, activities completed,
 * work handed in and reviewed, resources added and opened.
 * 200: { items: [{ id, type, at, title, detail }] }   404: USER_NOT_FOUND
 */
export function getTraineeActivity(userId) {
  // The history of one person in the caller's scope.
  return api.get(`/users/${userId}/activity`);
}
