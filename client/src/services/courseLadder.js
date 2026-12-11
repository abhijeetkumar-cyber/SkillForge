// The enrollment statuses.
import { ENROLLMENT_STATUS } from '@/constants/training';
// The enrollments table.
import { enrollments } from '@/data/enrollments';
// The trainee's learning path (order, states and the lock).
import { buildPathState, requireCourseOpen } from '@/services/trainingPathService';
// The public shape of one enrollment (status, overdue, progress, assignedBy).
import { toPublicEnrollment } from '@/services/profileService';

/*
 * The course ladder rules, shared by courseService (the ladder, the catalogue order) and
 * courseLearningService (the 403 COURSE_LOCKED check). Phase 2: the same module in the API.
 *
 * Since 4.41 the trainee's order is their learning path (trainingPathService): top to bottom.
 * sortForLadder stays for the catalogue order of other lists. The old ladder order, bottom to top:
 *   1. completed courses, oldest completion first (they are below the snake);
 *   2. open courses by due date, earliest first (no due date last);
 *   3. then by the date they were assigned, oldest first.
 * The first open course is the "current" rung. A trainee works up the ladder in this order:
 * a course above the current rung is locked (403 COURSE_LOCKED) until the trainee reaches it.
 */

/** Sorts public enrollments into ladder order (bottom first). Returns a new array. */
export function sortForLadder(items) {
  // Split the done courses from the open ones.
  const done = items.filter((item) => item.status === ENROLLMENT_STATUS.COMPLETED);
  const open = items.filter((item) => item.status !== ENROLLMENT_STATUS.COMPLETED);
  // Completed: oldest completion first.
  done.sort((a, b) => a.completedAt.localeCompare(b.completedAt));
  // Open: due date first ('9999' puts "no due date" last), then the assigned date, then the id (a stable order).
  open.sort(
    (a, b) =>
      (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
      (a.assignedAt ?? '').localeCompare(b.assignedAt ?? '') ||
      a.id.localeCompare(b.id),
  );
  return [...done, ...open];
}

/** The public enrollments of one person in ladder order. */
export function ladderEnrollmentsOf(person, now = new Date()) {
  const items = enrollments.filter((row) => row.userId === person.id).map((row) => toPublicEnrollment(row, now));
  return sortForLadder(items);
}

/**
 * The course path of one person, top to bottom (it was a ladder, bottom to top, before 4.41).
 * The order is the trainee's learning path (trainingPathService). Each rung keeps the old fields and adds:
 *   state:    completed | current | open | locked
 *   lockedBy: the courses to complete first (locked only)
 * status keeps the old values for older code: completed, current, or upcoming (open and locked).
 * position: the number of completed courses.
 */
export function buildLadder(person, now = new Date()) {
  const state = buildPathState(person, now);
  const rungs = state.items.map((item) => ({
    id: item.course.id,
    enrollmentId: item.enrollment.id,
    title: item.course.title,
    state: item.state,
    status: item.state === 'completed' || item.state === 'current' ? item.state : 'upcoming',
    lockedBy: item.lockedBy,
    isOverdue: item.enrollment.isOverdue,
    dueDate: item.enrollment.dueDate,
    assignedAt: item.enrollment.assignedAt,
    assignedBy: item.enrollment.assignedBy,
    completedAt: item.enrollment.completedAt,
    score: item.enrollment.quizScore ?? null,
    progressPercent: item.enrollment.progressPercent,
    awaitingReview: item.enrollment.awaitingReview ?? false,
    groupName: item.groupName,
    instructions: item.instructions,
    // Why a course is locked, for its label. null on the other courses.
    lockedReason: item.state === 'locked' ? `Complete ${item.lockedBy.map((course) => `“${course.title}”`).join(' and ')} first` : null,
  }));
  const current = state.current;
  return { rungs, position: state.completedCount, total: state.total, current: current ? { id: current.course.id, title: current.course.title } : null };
}

/**
 * The path lock of a trainee: a locked course cannot open yet (403 COURSE_LOCKED).
 * The rule lives in trainingPathService.requireCourseOpen.
 */
export function requireLadderReached(user, courseId, now = new Date()) {
  requireCourseOpen(user, courseId, now);
}
