/**
 * Profiles and training numbers (Phase 7): the backend of getUserProfile() and trainingOf()
 * in client/src/services/profileService.js.
 *
 *   GET /users/:userId/profile    getUserProfile   { user, summary, enrollments, certificates, permissions }
 *
 * Who sees a profile: the person, an admin, the person's manager, and a trainee's trainer
 * (access.service.js). "Does not exist" and "not yours to see" give the same 404.
 * The numbers (status, overdue, progress, certificate status) are made here, never in pages.
 * Not built (no page calls them): GET /users with progress (listPeople) and GET /admin/overview.
 */

const { Enrollment, Certificate, Course, User, Department } = require('../models');
const { ENROLLMENT_SOURCES, ENROLLMENT_STATUS, CERTIFICATE_STATUS, EXPIRING_SOON_DAYS } = require('../models/enums');
const { env } = require('../config/env');
const { calendarDaysBetween } = require('../utils/dates');
const { canViewProfile, canAssignTrainer, canAssignCourse, findVisibleUser, sameId } = require('./access.service');
const { enrollmentLookups, toPublicEnrollment, trusted } = require('./enrollmentView');
const { idOf, iso, nameRef } = require('./presenters');

/** The status of a certificate: active, expiring (within EXPIRING_SOON_DAYS days) or expired. */
function certificateStatusOf(certificate, now) {
  const daysLeft = certificate.expiresAt ? calendarDaysBetween(certificate.expiresAt, now, env.APP_TIMEZONE) : null;
  if (daysLeft === null || daysLeft > EXPIRING_SOON_DAYS) return CERTIFICATE_STATUS.ACTIVE;
  return daysLeft >= 0 ? CERTIFICATE_STATUS.EXPIRING : CERTIFICATE_STATUS.EXPIRED;
}

/** One certificate as the API sends it (the mock's toPublicCertificate). */
function toPublicCertificate(certificate, course, now) {
  return {
    id: idOf(certificate),
    course: { id: idOf(certificate.courseId), title: course?.title ?? 'A removed course' },
    issuedAt: iso(certificate.issuedAt),
    expiresAt: iso(certificate.expiresAt),
    status: certificateStatusOf(certificate, now),
  };
}

/** Overdue first, then open training by due date, then completed (newest first). */
function compareEnrollments(a, b) {
  if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
  const aDone = a.status === ENROLLMENT_STATUS.COMPLETED;
  const bDone = b.status === ENROLLMENT_STATUS.COMPLETED;
  if (aDone !== bDone) return aDone ? 1 : -1;
  if (aDone) return b.completedAt.localeCompare(a.completedAt);
  return (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');
}

/** The numbers of the summary tiles (the mock's summarize). */
function summarize(items, certificateItems) {
  const count = (test) => items.filter(test).length;
  const mandatory = items.filter((item) => item.source === ENROLLMENT_SOURCES.MANDATORY);
  const completed = count((item) => item.status === ENROLLMENT_STATUS.COMPLETED);
  // Learning time: for each course, its length times the part of the lessons done.
  const minutes = items.reduce(
    (total, item) =>
      total + (item.course.lessonCount === 0 ? 0 : (item.course.durationMinutes * Math.min(item.completedLessonCount, item.course.lessonCount)) / item.course.lessonCount),
    0,
  );
  return {
    total: items.length,
    completed,
    inProgress: count((item) => item.status === ENROLLMENT_STATUS.IN_PROGRESS),
    notStarted: count((item) => item.status === ENROLLMENT_STATUS.NOT_STARTED),
    overdue: count((item) => item.isOverdue),
    completionPercent: items.length === 0 ? 0 : Math.round((completed / items.length) * 100),
    mandatory: {
      total: mandatory.length,
      completed: mandatory.filter((item) => item.status === ENROLLMENT_STATUS.COMPLETED).length,
      overdue: mandatory.filter((item) => item.isOverdue).length,
    },
    learningMinutes: Math.round(minutes),
    certificates: {
      valid: certificateItems.filter((item) => item.status !== CERTIFICATE_STATUS.EXPIRED).length,
      expiringSoon: certificateItems.filter((item) => item.status === CERTIFICATE_STATUS.EXPIRING).length,
      expired: certificateItems.filter((item) => item.status === CERTIFICATE_STATUS.EXPIRED).length,
    },
  };
}

/** All training data of one person: { items (public enrollments), certificateItems, summary }. */
async function trainingOf(person, now = new Date()) {
  const [rows, certificates] = await Promise.all([Enrollment.find({ userId: person._id }).lean(), Certificate.find({ userId: person._id }).lean()]);
  const lookups = await enrollmentLookups(rows);
  const items = rows
    .map((row) => toPublicEnrollment(row, lookups, now))
    .filter(Boolean)
    .sort(compareEnrollments);
  const missing = certificates.filter((row) => !lookups.courses.has(String(row.courseId)));
  const extraCourses = missing.length ? await Course.find({ _id: trusted(missing.map((row) => row.courseId)) }).select('title').lean() : [];
  const courseOf = (id) => lookups.courses.get(String(id)) ?? extraCourses.find((course) => String(course._id) === String(id));
  const certificateItems = certificates.map((row) => toPublicCertificate(row, courseOf(row.courseId), now)).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  return { items, certificateItems, summary: summarize(items, certificateItems) };
}

/**
 * GET /users/:userId/profile
 * 200: { user, summary, enrollments: [enrollment], certificates: [certificate], permissions }
 * 404 USER_NOT_FOUND (also when the viewer may not see this person)
 */
async function getUserProfile(viewer, userId) {
  const person = await findVisibleUser(viewer, userId);
  const now = new Date();
  const [{ items, certificateItems, summary }, manager, trainer, department] = await Promise.all([
    trainingOf(person, now),
    person.managerId ? User.findById(person.managerId).lean() : null,
    person.trainerId ? User.findById(person.trainerId).select('name').lean() : null,
    person.departmentId ? Department.findById(person.departmentId).select('name').lean() : null,
  ]);
  return {
    user: {
      id: idOf(person),
      name: person.name,
      jobTitle: person.jobTitle ?? '',
      role: person.role,
      employeeId: person.employeeId ?? null,
      avatarUrl: null,
      department: nameRef(department),
      email: person.email,
      createdAt: iso(person.createdAt),
      manager: nameRef(manager),
      trainer: nameRef(trainer),
    },
    summary,
    enrollments: items,
    certificates: certificateItems,
    permissions: {
      isOwnProfile: sameId(viewer._id, person._id),
      canViewManagerProfile: Boolean(manager) && canViewProfile(viewer, manager),
      canAssignTrainer: canAssignTrainer(viewer, person),
      canAssignCourse: canAssignCourse(viewer, person),
    },
  };
}

module.exports = { getUserProfile, trainingOf, toPublicCertificate, certificateStatusOf };
