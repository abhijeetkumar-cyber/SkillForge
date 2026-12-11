// The course statuses and the review states.
import { COURSE_STATUS, REVIEW_STATUS } from '@/constants/courses';
// The activity kind names, for the activity history.
import { ACTIVITY_TYPE_LABELS } from '@/constants/learning';
// The role values.
import { ROLES } from '@/constants/roles';
// The enrollment and learner statuses, and the "due soon" and "idle" limits.
import { DUE_SOON_DAYS, ENROLLMENT_STATUS, LEARNER_STATUS, LEARNER_STATUS_LABELS } from '@/constants/training';
// The tables.
import { courseActivities } from '@/data/courseActivities';
import { courses } from '@/data/courses';
import { departments } from '@/data/departments';
import { enrollments } from '@/data/enrollments';
import { submissions } from '@/data/submissions';
import { traineeResources } from '@/data/traineeResources';
import { users } from '@/data/users';
// wait() imitates network time.
import { wait } from '@/lib/wait';
// The access rules.
import { findVisibleUser, isTrainee, peopleVisibleTo, requireRole } from '@/services/accessRules';
// The saved activity completions of a person.
import { allCompletionsOf } from '@/services/activityProgressStore';
// The logged-in user of this "request", or a 401 error.
import { requireRequestUser } from '@/services/mockSession';
// The trainee's learning path (the current course of the path).
import { buildPathState } from '@/services/trainingPathService';
// The admin's settings: the number of idle days that make a trainee "falling behind".
import { currentSettings } from '@/services/settingsService';
// The same enrollment shapes and numbers as the profile page.
import { trainingOf } from '@/services/profileService';

/*
 * Mock of the supervision API (Phase 2: Express + Prisma). The numbers are made here, never in pages.
 *   GET /api/supervision?departmentId=&trainerId=&courseId=&status=&search=   getSupervision(filters)
 *   GET /api/users/:userId/activity                                             getTraineeActivity(userId)
 *   GET /api/trainer/overview                                                   getTrainerOverview()
 *
 * Who is in the list: a manager sees the trainees of their team, a trainer their trainees,
 * an admin every trainee. Trainees cannot use it.
 */

// Fake network time, in milliseconds.
const LATENCY_MS = 400;
// One day in milliseconds.
const DAY_MS = 24 * 60 * 60 * 1000;

/** The trainees this viewer supervises (active and deactivated), or a 403 error. */
export function supervisedTrainees(viewer) {
  requireRole(viewer, [ROLES.MANAGER, ROLES.TRAINER, ROLES.ADMIN], 'Only managers, trainers and admins can see trainee progress.');
  return (peopleVisibleTo(viewer) ?? []).filter(isTrainee);
}

/** { id, name } of a user, or null. */
function refOf(userId) {
  const person = users.find((candidate) => candidate.id === userId);
  return person ? { id: person.id, name: person.name } : null;
}

/** The department of a person as { id, name }, or null. */
function departmentOf(person) {
  const department = departments.find((candidate) => candidate.id === person.departmentId);
  return department ? { id: department.id, name: department.name } : null;
}

/**
 * How a trainee is doing, from their public enrollments.
 * Falling behind: an open course is overdue, or an open course has had no activity for
 * fallingBehindIdleDays days (the admin's setting; counted from the last activity, else the start or assign date).
 */
export function learnerStatusOf(items, now) {
  const open = items.filter((item) => item.status !== ENROLLMENT_STATUS.COMPLETED);
  if (items.length === 0) return { status: LEARNER_STATUS.NO_COURSES, reason: null };
  if (open.length === 0) return { status: LEARNER_STATUS.COMPLETED, reason: null };
  const overdue = open.find((item) => item.isOverdue);
  if (overdue) return { status: LEARNER_STATUS.FALLING_BEHIND, reason: `${overdue.course.title} is overdue` };
  // The admin's setting (the default is FALLING_BEHIND_IDLE_DAYS in constants/training.js).
  const idleDays = currentSettings().fallingBehindIdleDays;
  const idle = open.find((item) => {
    // The last sign of life: the last activity, else the start date, else the assign date.
    const since = item.lastActivityAt ?? item.startDate ?? item.assignedAt;
    // The course has not started yet (a start date in the future): not idle.
    if (!since || new Date(since) > now) return false;
    return now - new Date(since) > idleDays * DAY_MS;
  });
  if (idle) return { status: LEARNER_STATUS.FALLING_BEHIND, reason: `No activity in ${idle.course.title} for ${idleDays}+ days` };
  if (open.some((item) => item.status === ENROLLMENT_STATUS.IN_PROGRESS)) return { status: LEARNER_STATUS.LEARNING, reason: null };
  return { status: LEARNER_STATUS.NOT_STARTED, reason: null };
}

/** Pending reviews of a trainee (work waiting for the trainer). */
function pendingReviewsOf(userId) {
  return submissions.filter((submission) => submission.userId === userId && submission.status === REVIEW_STATUS.PENDING).length;
}

/** One trainee row of the directory. */
export function toTraineeRow(person, now) {
  const { items, summary } = trainingOf(person, now);
  const open = items.filter((item) => item.status !== ENROLLMENT_STATUS.COMPLETED);
  // Overall progress: lessons done out of all lessons of the assigned courses.
  const totalLessons = items.reduce((sum, item) => sum + item.course.lessonCount, 0);
  const doneLessons = items.reduce((sum, item) => sum + Math.min(item.completedLessonCount, item.course.lessonCount), 0);
  const { status, reason } = learnerStatusOf(items, now);
  // The path: the course to do now, and how far along the path the trainee is.
  const path = buildPathState(person, now);
  // The newest activity of any course.
  const lastActivityAt = items.reduce((latest, item) => (item.lastActivityAt && (!latest || item.lastActivityAt > latest) ? item.lastActivityAt : latest), null);
  return {
    id: person.id,
    name: person.name,
    email: person.email,
    employeeId: person.employeeId ?? null,
    jobTitle: person.jobTitle,
    accountStatus: person.status,
    department: departmentOf(person),
    manager: refOf(person.managerId),
    trainer: refOf(person.trainerId),
    activeCourses: open.length,
    completedCourses: summary.completed,
    totalCourses: summary.total,
    overdueCourses: summary.overdue,
    progressPercent: totalLessons === 0 ? 0 : Math.round((doneLessons / totalLessons) * 100),
    // Lessons and assessments still to do in the open courses, and work waiting for the trainer.
    pendingTasks: open.reduce((sum, item) => sum + Math.max(0, item.course.lessonCount - item.completedLessonCount), 0),
    pendingReviews: pendingReviewsOf(person.id),
    status,
    statusLabel: LEARNER_STATUS_LABELS[status],
    statusReason: reason,
    lastActivityAt,
    // { id, title } of the current course of the path, or null (no path, or every course done).
    currentCourse: path.current ? { id: path.current.course.id, title: path.current.course.title } : null,
    pathCompleted: path.completedCount,
    pathTotal: path.total,
    courseIds: items.map((item) => item.course.id),
  };
}

/**
 * GET /api/supervision?departmentId=&trainerId=&courseId=&status=&search=
 * 200: { totals: { trainees, activelyLearning, fallingBehind, completed, pendingAssessments, upcomingDeadlines },
 *        items: [trainee row], upcomingDeadlines: [{ trainee, course, dueDate, progressPercent, isOverdue }],
 *        filters: { departments, trainers, courses } (the options of the filter menus) }
 * The totals count the filtered list. 403: FORBIDDEN (trainees)
 */
export async function getSupervision(filters = {}) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  const now = new Date();
  const everyone = supervisedTrainees(viewer).map((person) => toTraineeRow(person, now));
  const search = String(filters.search ?? '').trim().toLowerCase();
  const items = everyone
    .filter((row) => !filters.departmentId || row.department?.id === filters.departmentId)
    .filter((row) => !filters.trainerId || row.trainer?.id === filters.trainerId)
    .filter((row) => !filters.courseId || row.courseIds.includes(filters.courseId))
    .filter((row) => !filters.status || row.status === filters.status)
    .filter((row) => !search || [row.name, row.email, row.employeeId ?? '', row.jobTitle].some((text) => text.toLowerCase().includes(search)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const ids = new Set(items.map((row) => row.id));
  // Open courses with a due date within DUE_SOON_DAYS days (or already overdue), nearest first.
  const soon = new Date(now.getTime() + DUE_SOON_DAYS * DAY_MS).toISOString();
  const deadlines = enrollments
    .filter((row) => ids.has(row.userId) && !row.completedAt && row.dueDate && row.dueDate <= soon)
    .filter((row) => !filters.courseId || row.courseId === filters.courseId)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map((row) => {
      const course = courses.find((candidate) => candidate.id === row.courseId);
      return {
        id: row.id,
        trainee: refOf(row.userId),
        course: { id: course.id, title: course.title },
        dueDate: row.dueDate,
        isOverdue: row.dueDate < now.toISOString(),
        progressPercent: course.lessonCount === 0 ? 0 : Math.round((Math.min(row.completedLessonCount, course.lessonCount) / course.lessonCount) * 100),
      };
    });
  const count = (status) => items.filter((row) => row.status === status).length;
  // The filter menus list only values that occur in the viewer's trainees.
  const unique = (list) => [...new Map(list.filter(Boolean).map((entry) => [entry.id, entry])).values()].sort((a, b) => a.name.localeCompare(b.name));
  return {
    totals: {
      trainees: items.length,
      activelyLearning: count(LEARNER_STATUS.LEARNING),
      fallingBehind: count(LEARNER_STATUS.FALLING_BEHIND),
      completed: count(LEARNER_STATUS.COMPLETED),
      pendingAssessments: items.reduce((sum, row) => sum + row.pendingReviews, 0),
      upcomingDeadlines: deadlines.filter((deadline) => !deadline.isOverdue).length,
    },
    items: items.map(({ courseIds, ...row }) => row),
    upcomingDeadlines: deadlines.slice(0, 10),
    filters: {
      departments: unique(everyone.map((row) => row.department)),
      trainers: unique(everyone.map((row) => row.trainer)),
      courses: unique(
        everyone.flatMap((row) => row.courseIds).map((id) => {
          const course = courses.find((candidate) => candidate.id === id);
          return course ? { id: course.id, name: course.title } : null;
        }),
      ),
    },
  };
}

/**
 * GET /api/users/:userId/activity
 * The trainee's history, newest first: courses assigned, activities completed, work handed in
 * and reviewed, resources added and opened.
 * 200: { items: [{ id, type, at, title, detail }] }   404: USER_NOT_FOUND
 */
export async function getTraineeActivity(userId) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  const person = findVisibleUser(viewer, userId);
  const courseTitle = (courseId) => courses.find((course) => course.id === courseId)?.title ?? 'Deleted course';
  const activityOf = (activityId) => courseActivities.find((activity) => activity.id === activityId);
  const items = [];
  for (const row of enrollments.filter((enrollment) => enrollment.userId === person.id)) {
    if (row.assignedAt) items.push({ id: `assigned-${row.id}`, type: 'assigned', at: row.assignedAt, title: `Assigned ${courseTitle(row.courseId)}`, detail: refOf(row.assignedById)?.name ? `By ${refOf(row.assignedById).name}` : 'Mandatory' });
    if (row.completedAt) items.push({ id: `completed-${row.id}`, type: 'course-completed', at: row.completedAt, title: `Completed ${courseTitle(row.courseId)}`, detail: row.quizScore !== null && row.quizScore !== undefined ? `Average score ${row.quizScore}%` : '' });
  }
  for (const row of allCompletionsOf(person.id)) {
    const activity = activityOf(row.activityId);
    items.push({
      id: `activity-${row.courseId}-${row.activityId}`,
      type: 'activity',
      at: row.completedAt,
      title: `${ACTIVITY_TYPE_LABELS[activity?.type] ?? 'Activity'}: ${activity?.title ?? 'Deleted item'}`,
      detail: `${courseTitle(row.courseId)}${row.score !== null && row.score !== undefined ? ` · ${row.score}%` : ''}`,
    });
  }
  for (const row of submissions.filter((submission) => submission.userId === person.id)) {
    const title = activityOf(row.activityId)?.title ?? 'Deleted item';
    items.push({ id: `submitted-${row.id}`, type: 'submitted', at: row.submittedAt, title: `Handed in ${title}`, detail: `${courseTitle(row.courseId)} · attempt ${row.attempt}` });
    if (row.reviewedAt) {
      items.push({
        id: `reviewed-${row.id}`,
        type: row.status === REVIEW_STATUS.PASSED ? 'review-passed' : 'review-returned',
        at: row.reviewedAt,
        title: `${row.status === REVIEW_STATUS.PASSED ? 'Passed' : 'Returned'}: ${title}`,
        detail: `${row.marks} of ${row.maxMarks} marks · by ${refOf(row.reviewedById)?.name ?? 'trainer'}`,
      });
    }
  }
  for (const row of traineeResources.filter((resource) => resource.traineeId === person.id)) {
    items.push({ id: `resource-${row.id}`, type: 'resource-added', at: row.addedAt, title: `Resource added: ${row.title}`, detail: `By ${refOf(row.addedById)?.name ?? 'someone'}` });
    if (row.openedAt) items.push({ id: `opened-${row.id}`, type: 'resource-opened', at: row.openedAt, title: `Opened ${row.title}`, detail: '' });
  }
  return { items: items.sort((a, b) => b.at.localeCompare(a.at)) };
}

/**
 * GET /api/trainer/overview
 * 200: { courses: { total, draft, published, archived }, assignedTrainees, pendingSubmissions,
 *        fallingBehind: [trainee row], recentCourses: [{ id, title, status, updatedAt }] }
 * 403: FORBIDDEN (not a trainer)
 */
export async function getTrainerOverview() {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.TRAINER], 'Only trainers have this overview.');
  const now = new Date();
  const mine = courses.filter((course) => course.trainerId === viewer.id);
  const mineIds = new Set(mine.map((course) => course.id));
  const count = (status) => mine.filter((course) => course.status === status).length;
  // Everyone who has one of the trainer's courses.
  const assignedTrainees = new Set(enrollments.filter((row) => mineIds.has(row.courseId)).map((row) => row.userId)).size;
  // Work waiting for this trainer: in their courses, or from their trainees.
  const pendingSubmissions = submissions.filter((submission) => {
    if (submission.status !== REVIEW_STATUS.PENDING) return false;
    const trainee = users.find((person) => person.id === submission.userId);
    return mineIds.has(submission.courseId) || trainee?.trainerId === viewer.id;
  }).length;
  const rows = supervisedTrainees(viewer).map((person) => toTraineeRow(person, now));
  return {
    courses: { total: mine.length, draft: count(COURSE_STATUS.DRAFT), published: count(COURSE_STATUS.PUBLISHED), archived: count(COURSE_STATUS.ARCHIVED) },
    trainees: rows.length,
    assignedTrainees,
    pendingSubmissions,
    fallingBehind: rows.filter((row) => row.status === LEARNER_STATUS.FALLING_BEHIND).map(({ courseIds, ...row }) => row),
    recentCourses: [...mine]
      .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
      .slice(0, 5)
      .map((course) => ({ id: course.id, title: course.title, status: course.status, updatedAt: course.updatedAt, lessonCount: course.lessonCount })),
  };
}
