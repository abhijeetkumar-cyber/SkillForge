// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/*
 * The learner course catalogue and course page through the API (Phase 9; backend Phase 6, catalogue.service.js):
 *
 *   GET /api/courses              getCourseCatalog()
 *       200: { items: [course], summary: { total, enrolled, completed, inProgress } }
 *   GET /api/courses/:courseId    getCourseDetails(courseId)
 *       200: { course, chapters: [{ id, title, order, isFinal, activities: [{ id, type, title, minutes }] }],
 *              enrollment, certificate, permissions: { canLearn, canOpenActivities, isCompleted } }
 *       403: COURSE_LOCKED (a trainee's path is not there yet)   404: COURSE_NOT_FOUND
 *
 * Each course carries "pathStatus", the place it has on the learner's pathway (the server makes it):
 *   completed  the enrollment has a completion date
 *   current    the first open course of the learner
 *   upcoming   enrolled, not started or later in the queue
 *   locked     not assigned: browse only. Nobody enrolls themselves.
 * The catalogue lists published courses and the courses the learner already has (an archived one stays).
 */

/**
 * GET /api/courses: every published course, with the learner's enrollment, in journey order.
 * 200: { items: [course], summary: { total, enrolled, completed, inProgress } }
 */
export function getCourseCatalog() {
  return api.get('/courses');
}

/**
 * GET /api/courses/:courseId: one course with its trainer, chapter outline and the learner's enrollment.
 * Everyone who is logged in can read the outline of a published course (browse only); only people
 * the course was assigned to can open the activities, and only until the course is completed.
 * 200: { course, chapters, enrollment, certificate, permissions }
 * 403: COURSE_LOCKED   404: COURSE_NOT_FOUND (a draft, or an archived course the learner does not have)
 */
export function getCourseDetails(courseId) {
  return api.get(`/courses/${encodeURIComponent(courseId)}`);
}
