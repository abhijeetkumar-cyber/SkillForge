// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/*
 * The trainee dashboard through the API (Phase 9; backend Phase 7, learnerHome.service.js):
 *
 *   GET /api/users/me/learning-home    getMyLearningHome()
 *
 * It answers four questions in one request:
 *   What am I learning?  the path summary and the assigned courses
 *   What is next?        "Continue learning": the next unfinished activity of the current course
 *   What is done?        the completed courses
 *   What is due?         deadlines, quizzes to take, assignments to hand in, work waiting for review or returned
 * Only trainees have a learning path (403 for other roles: they use the management workspace).
 */

/**
 * GET /api/users/me/learning-home
 * 200: { path, counts, continueLearning, deadlines, quizzes, assignments: { toDo, awaitingReview, returned }, completedCourses, recentActivity }
 *   counts: { enrolled, inProgress, completed, pendingAssignments, upcomingAssessments, awaitingReview }
 *   continueLearning also has: lastPosition (the last checked item of the course, or null) and remainingMinutes
 * 403: FORBIDDEN (staff roles)
 */
export function getMyLearningHome() {
  return api.get('/users/me/learning-home');
}
