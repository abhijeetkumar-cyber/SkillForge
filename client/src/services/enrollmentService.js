// The topic names of the courses.
import { RESOURCE_TOPIC_LABELS } from '@/constants/resources';
// The role names, and the enrollment sources.
import { ROLES } from '@/constants/roles';
import { ENROLLMENT_SOURCE_LABELS, ENROLLMENT_STATUS } from '@/constants/training';
// The course statuses and priority labels.
import { COURSE_LEVEL_LABELS, COURSE_STATUS } from '@/constants/courses';
// The mock tables.
import { courses } from '@/data/courses';
import { departments } from '@/data/departments';
import { enrollments, saveEnrollments } from '@/data/enrollments';
import { users } from '@/data/users';
// The groups (for the "From group" label).
import { groups } from '@/data/groups';
// wait() imitates network time.
import { wait } from '@/lib/wait';
// The same rules as the "Assign course" form.
import { assignCoursesSchema } from '@/schemas/enrollmentSchemas';
// The shared access rules.
import { canAssignCourse, canViewProfile, findVisibleUser, isTrainee, peopleVisibleTo, requireRole } from '@/services/accessRules';
// The error every service throws.
import { ApiError } from '@/services/apiError';
// The logged-in user of this "request", or a 401 error.
import { requireRequestUser } from '@/services/mockSession';
// The enrollment shape every page uses.
import { toPublicEnrollment } from '@/services/profileService';
// Check a body with a schema, or throw 422.
import { parseBody } from '@/services/validate';
// Enrollment rows (shared with the path and group services).
import { addEnrollmentRow, endOfDayIso } from '@/services/enrollmentRows';
// The trainee's learning path: a new course goes to its end.
import { ensurePath } from '@/services/trainingPathService';

/*
 * Mock of the assignment API (Phase 2: Express + Prisma). Only the trainee's manager or
 * trainer assigns courses; nobody enrolls themselves:
 *   GET  /api/users/:userId/assignable-courses   listAssignableCourses(userId)
 *   POST /api/users/:userId/enrollments          assignCourse(userId, { courseId, startDate, dueDate, priority, instructions })
 *   GET  /api/assignable-trainees                listAssignableTrainees()
 *   POST /api/enrollments/bulk                   assignCourseToTrainees({ courseId, traineeIds, startDate, dueDate, priority, instructions })
 *   GET  /api/courses/:courseId/assignments      listCourseAssignments(courseId)   (the course's trainer, admins)
 *
 * Only published courses can be assigned. One row per trainee and course: a course the trainee
 * already has (open or completed) is never assigned twice.
 */

// Fake network time, in milliseconds.
const LATENCY_MS = 400;
// Course availability for one trainee, as the modal shows it.
const AVAILABILITY = Object.freeze({ AVAILABLE: 'available', ASSIGNED: 'assigned', COMPLETED: 'completed' });

/**
 * The trainee the viewer may assign courses to, or an error:
 *   403 for roles that never assign (admin, trainee), 404 for a person the viewer may not see,
 *   403 for a person the viewer can see who is not the viewer's trainee (a trainer in the manager's team).
 */
function requireAssignableTrainee(viewer, userId) {
  // Only managers and trainers assign courses.
  requireRole(viewer, [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only an admin or a trainee’s manager or trainer can assign courses.');
  // The person, or 404.
  const person = findVisibleUser(viewer, userId);
  // Visible, but not a trainee of the viewer.
  if (!canAssignCourse(viewer, person)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'You can assign courses only to your own trainees.' });
  }
  return person;
}

// endOfDayIso stays importable from here (older pages use it).
export { endOfDayIso };

/** The department of a person as { id, name }, or null. */
function departmentOf(person) {
  const department = departments.find((candidate) => candidate.id === person.departmentId);
  return department ? { id: department.id, name: department.name } : null;
}

/** The trainer of a course as { id, name }, or null. */
function trainerNameOf(course) {
  const trainer = users.find((person) => person.id === course.trainerId);
  return trainer ? { id: trainer.id, name: trainer.name } : null;
}

/**
 * Why this trainee cannot get this course, as { code, reason }, or null when they can.
 * One row per trainee and course (Phase 2: a unique key on userId + courseId).
 */
function blockerOf(trainee, course) {
  const existing = enrollments.find((row) => row.userId === trainee.id && row.courseId === course.id);
  if (existing?.completedAt) return { code: 'COURSE_COMPLETED', reason: 'Already completed' };
  if (existing) return { code: 'ALREADY_ASSIGNED', reason: 'Already assigned' };
  return null;
}

/** The course to assign: it must exist and be published. */
function requireAssignableCourse(courseId) {
  const course = courses.find((candidate) => candidate.id === courseId);
  if (!course) throw new ApiError({ status: 404, code: 'COURSE_NOT_FOUND', message: 'This course does not exist.', field: 'courseId' });
  if (course.status !== COURSE_STATUS.PUBLISHED) {
    throw new ApiError({ status: 409, code: 'COURSE_NOT_PUBLISHED', message: 'Only published courses can be assigned.', field: 'courseId' });
  }
  return course;
}

/** Make one enrollment row (the caller saves) and add the course to the end of the trainee's path. */
function createEnrollment(viewer, trainee, course, values, now) {
  const row = addEnrollmentRow(viewer, trainee.id, course, values, now);
  ensurePath(trainee);
  return row;
}

/**
 * GET /api/users/:userId/assignable-courses
 * The published courses, each with its state for this trainee (the manager's "Add Course" search).
 * 200:  { trainee: { id, name }, items: [{ id, title, description, level, levelLabel, categoryId, categoryLabel,
 *         lessonCount, durationMinutes, trainer, availability, reason }] }   availability: available | assigned | completed
 * 401:  UNAUTHENTICATED   403: FORBIDDEN   404: USER_NOT_FOUND
 */
export async function listAssignableCourses(userId) {
  // The logged-in user, or 401.
  const viewer = requireRequestUser();
  // Imitate network time.
  await wait(LATENCY_MS);
  // The trainee, or 403/404.
  const trainee = requireAssignableTrainee(viewer, userId);
  const items = courses
    // Only published courses can be assigned (drafts and archived courses are not in the library).
    .filter((course) => course.status === COURSE_STATUS.PUBLISHED)
    .map((course) => {
      // Why it cannot be picked, or null.
      const blocker = blockerOf(trainee, course);
      return {
        id: course.id,
        title: course.title,
        description: course.description ?? '',
        level: course.level ?? null,
        levelLabel: COURSE_LEVEL_LABELS[course.level] ?? null,
        categoryId: course.categoryId,
        categoryLabel: RESOURCE_TOPIC_LABELS[course.categoryId] ?? course.categoryId,
        lessonCount: course.lessonCount,
        durationMinutes: course.durationMinutes,
        trainer: trainerNameOf(course),
        availability: blocker?.code === 'COURSE_COMPLETED' ? AVAILABILITY.COMPLETED : blocker ? AVAILABILITY.ASSIGNED : AVAILABILITY.AVAILABLE,
        // The modal shows this text next to a course that cannot be picked.
        reason: blocker?.reason ?? null,
      };
    })
    // A to Z.
    .sort((a, b) => a.title.localeCompare(b.title));
  return { trainee: { id: trainee.id, name: trainee.name }, items };
}

/**
 * POST /api/users/:userId/enrollments
 * Body: { courseId, startDate, dueDate, priority, instructions }   dates: "YYYY-MM-DD", today or later, or null
 * 201:  enrollment (the profile shape, with assignedBy { id, name, role })
 * 401:  UNAUTHENTICATED
 * 403:  FORBIDDEN (not the trainee's manager or trainer)
 * 404:  USER_NOT_FOUND, COURSE_NOT_FOUND
 * 409:  ALREADY_ASSIGNED, COURSE_COMPLETED (a course is never assigned twice), COURSE_NOT_PUBLISHED
 * 422:  VALIDATION_ERROR with the field
 */
export async function assignCourse(userId, input) {
  // The logged-in user, or 401.
  const viewer = requireRequestUser();
  // Imitate network time.
  await wait(LATENCY_MS);
  // The trainee, or 403/404.
  const trainee = requireAssignableTrainee(viewer, userId);
  // The same schema as the bulk form, with this one trainee.
  const values = parseBody(assignCoursesSchema, { ...input, traineeIds: [trainee.id] });
  const course = requireAssignableCourse(values.courseId);
  const blocker = blockerOf(trainee, course);
  if (blocker) {
    const message = blocker.code === 'COURSE_COMPLETED' ? `${trainee.name} already completed this course.` : `${trainee.name} already has this course.`;
    throw new ApiError({ status: 409, code: blocker.code, message, field: 'courseId' });
  }
  const now = new Date();
  const row = createEnrollment(viewer, trainee, course, values, now);
  // Save it (Phase 2: prisma.enrollment.create()).
  saveEnrollments();
  // 201 Created: the new enrollment in the profile shape.
  return toPublicEnrollment(row, now);
}

/**
 * GET /api/assignable-trainees
 * The trainees this manager or trainer may assign courses to, for the "Assign Course" form.
 * 200: { items: [{ id, name, employeeId, jobTitle, department, managerId }], departments: [{ id, name, count }] }
 * 403: FORBIDDEN (admins and trainees do not assign)
 */
export async function listAssignableTrainees() {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only staff assign courses.');
  const items = (peopleVisibleTo(viewer) ?? [])
    // Active trainees of the viewer.
    .filter((person) => person.status === 'active' && canAssignCourse(viewer, person))
    .map((person) => ({
      id: person.id,
      name: person.name,
      employeeId: person.employeeId ?? null,
      jobTitle: person.jobTitle,
      department: departmentOf(person),
      managerId: person.managerId ?? null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  // The departments of these trainees, to pick a whole team at once.
  const byDepartment = new Map();
  for (const item of items) {
    if (!item.department) continue;
    const entry = byDepartment.get(item.department.id) ?? { ...item.department, count: 0 };
    entry.count += 1;
    byDepartment.set(item.department.id, entry);
  }
  return { items, departments: [...byDepartment.values()].sort((a, b) => a.name.localeCompare(b.name)) };
}

/**
 * POST /api/enrollments/bulk
 * Body: { courseId, traineeIds, startDate, dueDate, priority, instructions }
 * Each trainee is assigned or skipped (with the reason); one bad trainee does not stop the others.
 * 201: { course: { id, title }, assigned: [enrollment + trainee], skipped: [{ trainee: { id, name }, code, reason }] }
 * 403: FORBIDDEN   404: COURSE_NOT_FOUND   409: COURSE_NOT_PUBLISHED   422: VALIDATION_ERROR
 */
export async function assignCourseToTrainees(input) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only an admin or a trainee’s manager or trainer can assign courses.');
  const values = parseBody(assignCoursesSchema, input);
  const course = requireAssignableCourse(values.courseId);
  const now = new Date();
  const assigned = [];
  const skipped = [];
  // new Set() drops a trainee id sent twice.
  for (const traineeId of new Set(values.traineeIds)) {
    const person = users.find((candidate) => candidate.id === traineeId);
    // Not a trainee of the viewer (or no such user): skipped, with the same words for both.
    if (!person || !canViewProfile(viewer, person) || !canAssignCourse(viewer, person)) {
      skipped.push({ trainee: { id: traineeId, name: person && canViewProfile(viewer, person) ? person.name : 'Unknown trainee' }, code: 'FORBIDDEN', reason: 'Not your trainee' });
      continue;
    }
    if (person.status !== 'active') {
      skipped.push({ trainee: { id: person.id, name: person.name }, code: 'USER_DEACTIVATED', reason: 'Account deactivated' });
      continue;
    }
    const blocker = blockerOf(person, course);
    if (blocker) {
      skipped.push({ trainee: { id: person.id, name: person.name }, code: blocker.code, reason: blocker.reason });
      continue;
    }
    const row = createEnrollment(viewer, person, course, values, now);
    assigned.push({ ...toPublicEnrollment(row, now), trainee: { id: person.id, name: person.name } });
  }
  // One save for the whole request (Phase 2: one transaction with createMany()).
  if (assigned.length > 0) saveEnrollments();
  return { course: { id: course.id, title: course.title }, assigned, skipped };
}

/**
 * GET /api/courses/:courseId/assignments
 * Who has the course, with their status. The course's trainer and admins see every row;
 * a manager sees the rows of their team.
 * 200: { course: { id, title, status }, items: [enrollment + trainee { id, name, employeeId, department }],
 *        summary: { total, notStarted, inProgress, completed, overdue, awaitingReview } }
 * 403: FORBIDDEN (trainees)   404: COURSE_NOT_FOUND
 */
export async function listCourseAssignments(courseId) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN, ROLES.TRAINER, ROLES.MANAGER], 'You cannot see course assignments.');
  const course = courses.find((candidate) => candidate.id === courseId);
  if (!course) throw new ApiError({ status: 404, code: 'COURSE_NOT_FOUND', message: 'This course does not exist.' });
  const isOwner = viewer.role === ROLES.ADMIN || course.trainerId === viewer.id;
  const now = new Date();
  const items = enrollments
    .filter((row) => row.courseId === course.id)
    .map((row) => ({ row, person: users.find((candidate) => candidate.id === row.userId) }))
    // The owner sees everyone; others see only the people they may see.
    .filter(({ person }) => person && (isOwner || canViewProfile(viewer, person)))
    .map(({ row, person }) => ({
      ...toPublicEnrollment(row, now),
      trainee: { id: person.id, name: person.name, employeeId: person.employeeId ?? null, department: departmentOf(person), isTrainee: isTrainee(person) },
    }))
    .sort((a, b) => a.trainee.name.localeCompare(b.trainee.name));
  const count = (test) => items.filter(test).length;
  return {
    course: { id: course.id, title: course.title, status: course.status },
    items,
    summary: {
      total: items.length,
      notStarted: count((item) => item.status === ENROLLMENT_STATUS.NOT_STARTED),
      inProgress: count((item) => item.status === ENROLLMENT_STATUS.IN_PROGRESS),
      completed: count((item) => item.status === ENROLLMENT_STATUS.COMPLETED),
      overdue: count((item) => item.isOverdue),
      awaitingReview: count((item) => item.awaitingReview),
    },
  };
}

/**
 * GET /api/assignments?search=&courseId=&groupId=&status=
 * Every course assignment the viewer may see: admin all; manager their team; trainer their trainees
 * and everyone in their courses. Who received each course, how, and how far they are.
 * 200: { items: [{ id, trainee, course, assignedBy, assignedAt, startDate, dueDate, priority, source, sourceLabel,
 *        group, status, progressPercent, isOverdue, awaitingReview }], summary, filters: { courses, groups } }
 */
export async function listAssignments({ search = '', courseId = '', groupId = '', status = '' } = {}) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only staff see assignments.');
  const now = new Date();
  const text = search.trim().toLowerCase();
  const all = enrollments
    .map((row) => ({ row, person: users.find((candidate) => candidate.id === row.userId), course: courses.find((candidate) => candidate.id === row.courseId) }))
    .filter(({ person, course }) => person && course && isTrainee(person))
    // The viewer's rows: their trainees, or (trainer) the people in their own courses.
    .filter(({ person, course }) => viewer.role === ROLES.ADMIN || canAssignCourse(viewer, person) || (viewer.role === ROLES.TRAINER && course.trainerId === viewer.id));
  const items = all
    .filter(({ row }) => !courseId || row.courseId === courseId)
    .filter(({ row }) => !groupId || row.groupId === groupId)
    .map(({ row, person, course }) => {
      const view = toPublicEnrollment(row, now);
      const group = row.groupId ? groups.find((candidate) => candidate.id === row.groupId) : null;
      const assigner = users.find((candidate) => candidate.id === row.assignedById);
      return {
        id: row.id,
        trainee: { id: person.id, name: person.name, employeeId: person.employeeId ?? null, department: departmentOf(person) },
        course: { id: course.id, title: course.title },
        assignedBy: assigner ? { id: assigner.id, name: assigner.name, role: assigner.role } : null,
        assignedAt: row.assignedAt,
        startDate: row.startDate ?? null,
        dueDate: row.dueDate ?? null,
        priority: row.priority ?? 'normal',
        source: row.source,
        sourceLabel: group ? `Group: ${group.name}` : (ENROLLMENT_SOURCE_LABELS[row.source] ?? 'Assigned'),
        group: group ? { id: group.id, name: group.name } : null,
        status: view.status,
        progressPercent: view.progressPercent,
        isOverdue: view.isOverdue,
        awaitingReview: Boolean(row.awaitingReview),
      };
    })
    .filter((item) => !status || (status === 'overdue' ? item.isOverdue : item.status === status))
    .filter((item) => !text || [item.trainee.name, item.course.title, item.trainee.employeeId ?? ''].some((value) => value.toLowerCase().includes(text)))
    .sort((a, b) => (b.assignedAt ?? '').localeCompare(a.assignedAt ?? ''));
  const count = (test) => items.filter(test).length;
  const unique = (list) => [...new Map(list.map((entry) => [entry.id, entry])).values()].sort((a, b) => a.name.localeCompare(b.name));
  return {
    items,
    summary: { total: items.length, notStarted: count((item) => item.status === ENROLLMENT_STATUS.NOT_STARTED), inProgress: count((item) => item.status === ENROLLMENT_STATUS.IN_PROGRESS), completed: count((item) => item.status === ENROLLMENT_STATUS.COMPLETED), overdue: count((item) => item.isOverdue) },
    filters: {
      courses: unique(all.map(({ course }) => ({ id: course.id, name: course.title }))),
      groups: unique(all.filter(({ row }) => row.groupId).map(({ row }) => ({ id: row.groupId, name: groups.find((group) => group.id === row.groupId)?.name ?? 'A group' }))),
    },
  };
}
