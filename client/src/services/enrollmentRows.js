// The enrollments table.
import { enrollments } from '@/data/enrollments';
// The role values and the enrollment sources.
import { ROLES } from '@/constants/roles';
import { ENROLLMENT_SOURCES } from '@/constants/training';

/*
 * The small helpers that make an enrollment row. enrollmentService, trainingPathService and
 * groupService all assign courses, so the row is made in one place (no import loop between them).
 */

/** "2026-12-20" as the ISO time of the start of that day in local time, or null. */
export function startOfDayIso(dateText) {
  if (!dateText) return null;
  // An ISO time already: keep it.
  if (dateText.length > 10) return dateText;
  const [year, month, day] = dateText.split('-').map(Number);
  return new Date(year, month - 1, day).toISOString();
}

/** "2026-12-20" as the ISO time of the end of that day in local time, or null. */
export function endOfDayIso(dateText) {
  if (!dateText) return null;
  // An ISO time already: keep it.
  if (dateText.length > 10) return dateText;
  const [year, month, day] = dateText.split('-').map(Number);
  return new Date(year, month - 1, day, 23, 59, 59, 999).toISOString();
}

/** The enrollment source of a person who assigns: admin, manager or trainer (a group overrides it). */
export function sourceOf(viewer, groupId = null) {
  if (groupId) return ENROLLMENT_SOURCES.GROUP;
  if (viewer.role === ROLES.MANAGER) return ENROLLMENT_SOURCES.MANAGER;
  if (viewer.role === ROLES.ADMIN) return ENROLLMENT_SOURCES.ADMIN;
  return ENROLLMENT_SOURCES.TRAINER;
}

/** The enrollment of a trainee for a course, or undefined. */
export function enrollmentFor(userId, courseId) {
  return enrollments.find((row) => row.userId === userId && row.courseId === courseId);
}

/**
 * Make one enrollment row and add it to the table (the caller saves).
 * values: { startDate, dueDate, priority, instructions } with "YYYY-MM-DD" dates or ISO times.
 * groupId: the group whose assignment made the row, or null.
 */
export function addEnrollmentRow(viewer, traineeId, course, values, now = new Date(), groupId = null) {
  const row = {
    id: `enr_${crypto.randomUUID()}`,
    userId: traineeId,
    courseId: course.id,
    source: sourceOf(viewer, groupId),
    groupId,
    assignedById: viewer.id,
    assignedAt: now.toISOString(),
    startDate: startOfDayIso(values.startDate),
    dueDate: endOfDayIso(values.dueDate),
    priority: values.priority ?? 'normal',
    instructions: values.instructions ?? '',
    // The course version the trainee starts with (it goes up on each publish).
    courseVersion: course.version ?? 1,
    completedLessonCount: 0,
    startedAt: null,
    completedAt: null,
    lastActivityAt: null,
    quizScore: null,
    awaitingReview: false,
  };
  enrollments.push(row);
  return row;
}
