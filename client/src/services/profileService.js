// date-fns helper: the number of calendar days between two dates (it ignores the time of day).
import { differenceInCalendarDays } from 'date-fns';
// The role names, to compare roles without typing strings by hand.
import { ROLES } from '@/constants/roles';
// Fixed values and limits for training records (see src/constants/training.js).
import {
  // The status of a certificate: active, expiring or expired.
  CERTIFICATE_STATUS,
  // Training is "due soon" within this many days.
  DUE_SOON_DAYS,
  // Why a person has a course: mandatory, manager or self.
  ENROLLMENT_SOURCES,
  // The status of an enrollment: not started, in progress or completed.
  ENROLLMENT_STATUS,
  // A certificate "expires soon" within this many days.
  EXPIRING_SOON_DAYS,
} from '@/constants/training';
// The mock "certificates" table.
import { certificates } from '@/data/certificates';
// The mock "courses" table.
import { courses } from '@/data/courses';
// The mock "departments" table.
import { departments } from '@/data/departments';
// The mock "enrollments" table: which person takes which course, and how far they are.
import { enrollments } from '@/data/enrollments';
// The mock "users" table.
import { users } from '@/data/users';
// wait(ms) returns a Promise that resolves after ms milliseconds (fake network time).
import { wait } from '@/lib/wait';
// The error class that every service throws.
import { ApiError } from '@/services/apiError';
// Checks the session and gives back the logged-in user, like the auth middleware.
import { requireRequestUser } from '@/services/mockSession';
// Loads the saved activity progress (activity completions) into the enrollments table once,
// so the profile numbers include lessons finished on the course pages.
import '@/services/activityProgressStore';

// Fake network time for each profile request, in milliseconds.
const LATENCY_MS = 500;

// ---------------------------------------------------------------------------
// Access rules. In Phase 2 they run in the Express API for every request.
// ---------------------------------------------------------------------------

/** You can see your own profile; a manager sees their team; an admin sees everyone. */
function canViewProfile(viewer, person) {
  // true when any one of the three rules matches:
  // it is your own profile, you are an admin, or the person reports to you.
  return viewer.id === person.id || viewer.role === ROLES.ADMIN || person.managerId === viewer.id;
}

/** The people a manager or admin can list. Other roles get null (not allowed). */
function peopleVisibleTo(viewer) {
  // An admin gets every active user in the company.
  if (viewer.role === ROLES.ADMIN) return users.filter((person) => person.status === 'active');
  // A manager gets only the active people who report to them.
  if (viewer.role === ROLES.MANAGER) {
    return users.filter((person) => person.managerId === viewer.id && person.status === 'active');
  }
  // Employees and trainers may not list people. null tells the caller "not allowed".
  return null;
}

// ---------------------------------------------------------------------------
// Progress, worked out on the "server" so every page shows the same numbers.
// ---------------------------------------------------------------------------

// A small { id, name } object for a user id, or null when no user has that id.
function nameOf(userId) {
  // Find the user row with this id.
  const person = users.find((candidate) => candidate.id === userId);
  // Send only the id and the name, never the email or password.
  return person ? { id: person.id, name: person.name } : null;
}

// Turn one enrollment row into the shape the API sends, with the numbers worked out.
// "now" is passed in, so every row of one request uses the same moment.
// Exported: the course and dashboard services send the same enrollment shape.
export function toPublicEnrollment(enrollment, now) {
  // Find the course of this enrollment, to add its title, lesson count and length.
  const course = courses.find((candidate) => candidate.id === enrollment.courseId);
  // A completion date means the course is done. Boolean() turns the value into true or false.
  const isCompleted = Boolean(enrollment.completedAt);
  // Work out the status with a nested ternary (condition ? a : b):
  const status = isCompleted
    // A completion date: completed.
    ? ENROLLMENT_STATUS.COMPLETED
    // Not completed, but at least one lesson done: in progress.
    : enrollment.completedLessonCount > 0
      ? ENROLLMENT_STATUS.IN_PROGRESS
      // No lessons done: not started.
      : ENROLLMENT_STATUS.NOT_STARTED;
  // Days from today to the due date. Negative means the date has passed.
  // Self-chosen courses can have no due date, so the value is then null.
  const daysLeft = enrollment.dueAt ? differenceInCalendarDays(new Date(enrollment.dueAt), now) : null;

  // Build the object the page gets.
  return {
    id: enrollment.id,
    // The course as a small object, with the trainer's name joined in.
    // In Phase 2 Prisma "include" fetches the course and the trainer with the enrollment.
    course: {
      id: course.id,
      title: course.title,
      categoryId: course.categoryId,
      lessonCount: course.lessonCount,
      durationMinutes: course.durationMinutes,
      trainer: nameOf(course.trainerId),
    },
    // Why the person has the course (mandatory, manager or self).
    source: enrollment.source,
    // Who assigned it, as { id, name }, or null when nobody did.
    assignedBy: enrollment.assignedById ? nameOf(enrollment.assignedById) : null,
    assignedAt: enrollment.assignedAt,
    dueAt: enrollment.dueAt,
    // The status worked out above.
    status,
    // Overdue: not done, has a due date, and the due date has passed.
    isOverdue: !isCompleted && daysLeft !== null && daysLeft < 0,
    // Due soon: not done, has a due date, and it is today or within DUE_SOON_DAYS days.
    isDueSoon: !isCompleted && daysLeft !== null && daysLeft >= 0 && daysLeft <= DUE_SOON_DAYS,
    completedLessonCount: enrollment.completedLessonCount,
    // Lessons done as a whole percent. For example 3 of 8 lessons gives 38.
    progressPercent: Math.round((enrollment.completedLessonCount / course.lessonCount) * 100),
    startedAt: enrollment.startedAt,
    completedAt: enrollment.completedAt,
    lastActivityAt: enrollment.lastActivityAt,
    quizScore: enrollment.quizScore,
  };
}

// Turn one certificate row into the shape the API sends, with its status worked out.
function toPublicCertificate(certificate, now) {
  // Find the course the certificate is for.
  const course = courses.find((candidate) => candidate.id === certificate.courseId);
  // Days from today to the expiry date, or null when the certificate never expires.
  const daysLeft = certificate.expiresAt ? differenceInCalendarDays(new Date(certificate.expiresAt), now) : null;
  // Work out the status:
  const status =
    // No expiry date, or more than EXPIRING_SOON_DAYS days left: active.
    daysLeft === null || daysLeft > EXPIRING_SOON_DAYS
      ? CERTIFICATE_STATUS.ACTIVE
      // From 0 to EXPIRING_SOON_DAYS days left: expiring soon.
      : daysLeft >= 0
        ? CERTIFICATE_STATUS.EXPIRING
        // The expiry date has passed: expired.
        : CERTIFICATE_STATUS.EXPIRED;

  // Build the object the page gets: only the course id and title, not the full course.
  return {
    id: certificate.id,
    course: { id: course.id, title: course.title },
    issuedAt: certificate.issuedAt,
    expiresAt: certificate.expiresAt,
    status,
  };
}

/** Overdue first, then open training by due date, then completed (newest first). */
// A compare function for sort(): a negative result puts a first, a positive result puts b first.
function compareEnrollments(a, b) {
  // One is overdue and the other is not: the overdue one goes first.
  if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
  // Is each one completed?
  const aDone = a.status === ENROLLMENT_STATUS.COMPLETED;
  const bDone = b.status === ENROLLMENT_STATUS.COMPLETED;
  // One is completed and the other is open: the open one goes first.
  if (aDone !== bDone) return aDone ? 1 : -1;
  // Both completed: the newest completion date first (b compared with a gives the reverse order).
  if (aDone) return b.completedAt.localeCompare(a.completedAt);
  // Both open: the nearest due date first. No due date counts as '9999', so it goes last.
  return (a.dueAt ?? '9999').localeCompare(b.dueAt ?? '9999');
}

// Count the numbers for the summary tiles of a profile or a person card.
function summarize(items, certificateItems) {
  // A small helper: how many items pass the test function.
  const count = (test) => items.filter(test).length;
  // Only the mandatory courses (company rules), for the compliance numbers.
  const mandatory = items.filter((item) => item.source === ENROLLMENT_SOURCES.MANDATORY);
  // How many courses are completed.
  const completed = count((item) => item.status === ENROLLMENT_STATUS.COMPLETED);
  // Learning time in minutes: for each course, its length times the part of the lessons done.
  // reduce() adds the value of each item to "total", which starts at 0.
  const minutes = items.reduce(
    (total, item) => total + (item.course.durationMinutes * item.completedLessonCount) / item.course.lessonCount,
    0,
  );

  // Build the summary object.
  return {
    // All courses of the person.
    total: items.length,
    completed,
    inProgress: count((item) => item.status === ENROLLMENT_STATUS.IN_PROGRESS),
    notStarted: count((item) => item.status === ENROLLMENT_STATUS.NOT_STARTED),
    overdue: count((item) => item.isOverdue),
    // Completed courses as a whole percent. With no courses, 0 (no division by zero).
    completionPercent: items.length === 0 ? 0 : Math.round((completed / items.length) * 100),
    // The same numbers for the mandatory courses only.
    mandatory: {
      total: mandatory.length,
      completed: mandatory.filter((item) => item.status === ENROLLMENT_STATUS.COMPLETED).length,
      overdue: mandatory.filter((item) => item.isOverdue).length,
    },
    // Round the learning time to whole minutes.
    learningMinutes: Math.round(minutes),
    // Certificate counts. "valid" includes the ones that expire soon, because they still work.
    certificates: {
      valid: certificateItems.filter((item) => item.status !== CERTIFICATE_STATUS.EXPIRED).length,
      expiringSoon: certificateItems.filter((item) => item.status === CERTIFICATE_STATUS.EXPIRING).length,
      expired: certificateItems.filter((item) => item.status === CERTIFICATE_STATUS.EXPIRED).length,
    },
  };
}

// All training data of one person: their enrollments, certificates and summary.
// Exported: the dashboard service shows the same numbers as the profile.
export function trainingOf(person, now) {
  // The enrollments of this person, in three steps.
  const items = enrollments
    // Step 1: keep only this person's rows (Phase 2: a Prisma "where: { userId }").
    .filter((enrollment) => enrollment.userId === person.id)
    // Step 2: turn each row into the public shape with its status and progress.
    .map((enrollment) => toPublicEnrollment(enrollment, now))
    // Step 3: sort with the rules of compareEnrollments.
    .sort(compareEnrollments);
  // The certificates of this person, in three steps.
  const certificateItems = certificates
    // Step 1: keep only this person's rows.
    .filter((certificate) => certificate.userId === person.id)
    // Step 2: turn each row into the public shape with its status.
    .map((certificate) => toPublicCertificate(certificate, now))
    // Step 3: the newest certificate first.
    .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  // Return the two lists and the summary made from them.
  return { items, certificateItems, summary: summarize(items, certificateItems) };
}

// The public fields of a person, used by the profile and by the people list.
function toPublicPerson(person) {
  // Find the department row of the person.
  const department = departments.find((candidate) => candidate.id === person.departmentId);
  // Only safe fields: no password, and no email here (the profile adds the email itself).
  return {
    id: person.id,
    name: person.name,
    jobTitle: person.jobTitle,
    role: person.role,
    avatarUrl: person.avatarUrl,
    // The department as { id, name }, or null when the person has no department.
    department: department ? { id: department.id, name: department.name } : null,
  };
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------

/**
 * GET /api/users/:userId/profile
 * 200:     { user, summary, enrollments: [enrollment], certificates: [certificate], permissions }
 * 401:     UNAUTHENTICATED
 * 404:     USER_NOT_FOUND   (also when the viewer may not see this person)
 */
export async function getUserProfile(userId) {
  // Pretend the request travels over the network.
  await wait(LATENCY_MS);
  // The logged-in user who asks, or a 401 error.
  const viewer = requireRequestUser();

  // The person whose profile is asked for.
  const person = users.find((candidate) => candidate.id === userId);
  // The same 404 for "does not exist" and "not yours to see", so the
  // answer does not reveal who works here.
  if (!person || !canViewProfile(viewer, person)) {
    // 404 Not Found.
    throw new ApiError({ status: 404, code: 'USER_NOT_FOUND', message: 'This profile does not exist, or you cannot see it.' });
  }

  // One "now" for the whole request, so every date check agrees.
  const now = new Date();
  // Get the enrollments, certificates and summary of the person.
  const { items, certificateItems, summary } = trainingOf(person, now);
  // Find the person's manager (undefined when they have none).
  const manager = users.find((candidate) => candidate.id === person.managerId);

  // Build the answer.
  return {
    // The person, with a few extra fields that only the profile page shows.
    user: {
      // Copy the public fields of the person.
      ...toPublicPerson(person),
      email: person.email,
      createdAt: person.createdAt,
      // The manager as { id, name }, or null.
      manager: manager ? { id: manager.id, name: manager.name } : null,
    },
    summary,
    enrollments: items,
    certificates: certificateItems,
    // What the viewer may do on this page. The page uses these flags and does not repeat the rules.
    permissions: {
      // true when the viewer looks at their own profile.
      isOwnProfile: viewer.id === person.id,
      // true when there is a manager and the viewer may open the manager's profile,
      // so the page knows whether to show the manager's name as a link.
      canViewManagerProfile: Boolean(manager) && canViewProfile(viewer, manager),
    },
  };
}

/**
 * GET /api/users
 * 200:     { items: [{ ...person, summary }], total }   admin: everyone; manager: their team
 * 401:     UNAUTHENTICATED
 * 403:     FORBIDDEN   (employees and trainers)
 */
export async function listPeople() {
  // Pretend the request travels over the network.
  await wait(LATENCY_MS);
  // The logged-in user who asks, or a 401 error.
  const viewer = requireRequestUser();

  // The people this viewer may list, or null when the role may not list anyone.
  const people = peopleVisibleTo(viewer);
  // null: an employee or a trainer asked.
  if (!people) {
    // 403 Forbidden: logged in, but not allowed to see this list.
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only managers and admins can see other people’s training.' });
  }

  // One "now" for the whole request.
  const now = new Date();
  // Build the list in two steps.
  const items = people
    // Step 1: the public fields of each person plus their training summary.
    .map((person) => ({ ...toPublicPerson(person), summary: trainingOf(person, now).summary }))
    // Step 2: sort by name, A to Z. localeCompare sorts letters the way people expect.
    .sort((a, b) => a.name.localeCompare(b.name));

  // Send the list and how many people it has.
  return { items, total: items.length };
}
