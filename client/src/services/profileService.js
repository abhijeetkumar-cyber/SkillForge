// date-fns helper: the number of calendar days between two dates (it ignores the time of day).
import { differenceInCalendarDays } from 'date-fns';
// Fixed values and limits for training records (see src/constants/training.js).
import {
  // The status of a certificate: active, expiring or expired.
  CERTIFICATE_STATUS,
  // Training is "due soon" within this many days.
  DUE_SOON_DAYS,
  // Why a person has a course: mandatory, or assigned by a manager or a trainer.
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
// The mock "invites" table, for the pending invite count of the admin overview.
import { invites } from '@/data/invites';
// The role values, to count users by role and check a role filter.
import { ROLES } from '@/constants/roles';
// The course statuses and review states, for the admin overview.
import { COURSE_STATUS, REVIEW_STATUS } from '@/constants/courses';
// The handed-in work, for the admin overview.
import { submissions } from '@/data/submissions';
// wait(ms) returns a Promise that resolves after ms milliseconds (fake network time).
import { wait } from '@/lib/wait';
// The error class that every service throws.
import { ApiError } from '@/services/apiError';
// Checks the session and gives back the logged-in user, like the auth middleware.
import { requireRequestUser } from '@/services/mockSession';
// Who may see and change whom (shared by every service).
import { canAssignCourse, canAssignTrainer, canViewProfile, peopleVisibleTo, requireRole } from '@/services/accessRules';
// Loads the saved activity progress (activity completions) into the enrollments table once,
// so the profile numbers include lessons finished on the course pages.
import '@/services/activityProgressStore';

// Fake network time for each profile request, in milliseconds.
const LATENCY_MS = 500;

// The access rules (who sees which profile and list) live in accessRules.js.
// In Phase 2 they run in the Express API for every request.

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

// The same, with the role: { id, name, role }. Used for "assigned by", so the page can say
// whether a manager, a trainer or the admin gave the course.
function personRefOf(userId) {
  // Find the user row with this id.
  const person = users.find((candidate) => candidate.id === userId);
  // Only the id, name and role. null when no user has that id.
  return person ? { id: person.id, name: person.name, role: person.role } : null;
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
  // An assigned course can have no due date, so the value is then null.
  const daysLeft = enrollment.dueDate ? differenceInCalendarDays(new Date(enrollment.dueDate), now) : null;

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
    // Why the person has the course (mandatory, manager or trainer).
    source: enrollment.source,
    // Who assigned it, as { id, name, role }, or null when nobody did (old saved rows).
    assignedBy: enrollment.assignedById ? personRefOf(enrollment.assignedById) : null,
    // When it was assigned, and the due date (null: no due date).
    assignedAt: enrollment.assignedAt,
    dueDate: enrollment.dueDate,
    // The status worked out above.
    status,
    // Overdue: not done, has a due date, and the due date has passed.
    isOverdue: !isCompleted && daysLeft !== null && daysLeft < 0,
    // Due soon: not done, has a due date, and it is today or within DUE_SOON_DAYS days.
    isDueSoon: !isCompleted && daysLeft !== null && daysLeft >= 0 && daysLeft <= DUE_SOON_DAYS,
    completedLessonCount: enrollment.completedLessonCount,
    // Lessons done as a whole percent. For example 3 of 8 lessons gives 38. A completed course is 100,
    // even when its trainer added activities after the trainee finished.
    progressPercent: isCompleted ? 100 : course.lessonCount === 0 ? 0 : Math.round((enrollment.completedLessonCount / course.lessonCount) * 100),
    // Every activity handed in, but the trainer has not passed all of the work yet.
    awaitingReview: Boolean(enrollment.awaitingReview) && !isCompleted,
    // The assignment details (null on older rows): when to start, the priority and the note to the trainee.
    startDate: enrollment.startDate ?? null,
    priority: enrollment.priority ?? 'normal',
    instructions: enrollment.instructions ?? '',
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
  return (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');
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
    (total, item) => total + (item.course.lessonCount === 0 ? 0 : (item.course.durationMinutes * Math.min(item.completedLessonCount, item.course.lessonCount)) / item.course.lessonCount),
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
    employeeId: person.employeeId ?? null,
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
      // The trainer as { id, name }, or null (only trainees have one).
      trainer: nameOf(person.trainerId),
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
      // true when the viewer is this trainee's manager (sets the trainer).
      canAssignTrainer: canAssignTrainer(viewer, person),
      // true when the viewer is this trainee's manager or trainer (assigns courses).
      canAssignCourse: canAssignCourse(viewer, person),
    },
  };
}

/**
 * GET /api/users?role=&departmentId=&q=
 * filters: { role, departmentId, search } (each optional). search matches the name, the email
 *          and the job title, ignoring case. The filters only narrow the list the viewer may see.
 * 200:     { items: [{ ...person, status, manager, trainer, summary, permissions }], total }
 *          admin: every user of every role; manager: their team (managerId = the manager);
 *          trainer: their trainees (trainerId = the trainer)
 * 401:     UNAUTHENTICATED
 * 403:     FORBIDDEN   (trainees)
 */
export async function listPeople(filters = {}) {
  // Pretend the request travels over the network.
  await wait(LATENCY_MS);
  // The logged-in user who asks, or a 401 error.
  const viewer = requireRequestUser();

  // The people this viewer may list, or null when the role may not list anyone.
  const people = peopleVisibleTo(viewer);
  // null: a trainee asked.
  if (!people) {
    // 403 Forbidden: logged in, but not allowed to see this list.
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only admins, managers and trainers can see other people’s training.' });
  }

  // The filters, cleaned: an unknown role is ignored, and the search text is trimmed and in lower case.
  const role = Object.values(ROLES).includes(filters.role) ? filters.role : null;
  const departmentId = filters.departmentId || null;
  const search = String(filters.search ?? '').trim().toLowerCase();
  // Keep only the people that match every filter that was given.
  const matching = people.filter(
    (person) =>
      (!role || person.role === role) &&
      (!departmentId || person.departmentId === departmentId) &&
      (!search || [person.name, person.email, person.jobTitle].some((text) => text.toLowerCase().includes(search))),
  );

  // One "now" for the whole request.
  const now = new Date();
  // Build the list in two steps.
  const items = matching
    // Step 1: the public fields of each person, their manager and trainer, their training
    // summary, and what the viewer may do with them (the page shows buttons from these flags).
    .map((person) => ({
      ...toPublicPerson(person),
      // "active" or "deactivated": the admin sees both.
      status: person.status,
      // { id, name } or null.
      manager: nameOf(person.managerId),
      trainer: nameOf(person.trainerId),
      summary: trainingOf(person, now).summary,
      permissions: {
        canAssignTrainer: canAssignTrainer(viewer, person),
        canAssignCourse: canAssignCourse(viewer, person),
      },
    }))
    // Step 2: sort by name, A to Z. localeCompare sorts letters the way people expect.
    .sort((a, b) => a.name.localeCompare(b.name));

  // Send the list and how many people it has.
  return { items, total: items.length };
}

/**
 * GET /api/admin/overview
 * 200:     { users: { total, byRole: { employee, manager, trainer, admin } },
 *            training: { enrollments, completed, completionPercent, overdue, peopleWithOverdue },
 *            invites: { pending },
 *            courses: { total, draft, published, archived },
 *            reviews: { pending }, departments: { total }, accounts: { deactivated } }
 * 401:     UNAUTHENTICATED
 * 403:     FORBIDDEN   (not an admin)
 * The numbers are made here, so the admin page only shows them.
 */
export async function getAdminOverview() {
  // Pretend the request travels over the network.
  await wait(LATENCY_MS);
  // The logged-in user who asks, or a 401 error.
  const viewer = requireRequestUser();
  // Only the admin sees the whole company.
  requireRole(viewer, [ROLES.ADMIN], 'Only an admin can see the company overview.');

  // One "now" for the whole request.
  const now = new Date();
  // Users by role: start each role at 0, then count. Only active accounts count.
  const activeUsers = users.filter((person) => person.status === 'active');
  const byRole = Object.fromEntries(Object.values(ROLES).map((value) => [value, 0]));
  for (const person of activeUsers) byRole[person.role] += 1;
  // Every enrollment of every active user, in the public shape (status and overdue worked out).
  const summaries = activeUsers.map((person) => trainingOf(person, now));
  const allItems = summaries.flatMap((training) => training.items);
  const completed = allItems.filter((item) => item.status === ENROLLMENT_STATUS.COMPLETED).length;
  // Invites that are not used and not expired.
  const pending = invites.filter((invite) => invite.status === 'pending' && new Date(invite.expiresAt) > now).length;

  return {
    users: { total: activeUsers.length, byRole },
    training: {
      enrollments: allItems.length,
      completed,
      // Completed courses out of all assigned courses, as a whole percent (0 with none).
      completionPercent: allItems.length === 0 ? 0 : Math.round((completed / allItems.length) * 100),
      // Open courses past their due date, and how many people have one.
      overdue: allItems.filter((item) => item.isOverdue).length,
      peopleWithOverdue: summaries.filter((training) => training.summary.overdue > 0).length,
    },
    invites: { pending },
    courses: {
      total: courses.length,
      draft: courses.filter((course) => course.status === COURSE_STATUS.DRAFT).length,
      published: courses.filter((course) => course.status === COURSE_STATUS.PUBLISHED).length,
      archived: courses.filter((course) => course.status === COURSE_STATUS.ARCHIVED).length,
    },
    // Work waiting for a trainer's review.
    reviews: { pending: submissions.filter((submission) => submission.status === REVIEW_STATUS.PENDING).length },
    departments: { total: departments.length },
    accounts: { deactivated: users.filter((person) => person.status !== 'active').length },
  };
}
