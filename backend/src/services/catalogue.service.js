/**
 * The course catalogue of learners (Phase 6): the mock's client/src/services/courseService.js.
 *
 *   GET /courses              getCourseCatalog    every published course, plus the ones the user has
 *   GET /courses/:courseId    getCourseDetails    one course with its outline and the user's enrollment
 *
 * Everyone who is logged in can browse the published courses (browse only). Each course
 * carries "pathStatus", its place on the learner's way:
 *   completed  the enrollment has a completion date
 *   current    the first open course in ladder order (completed, then due date, then assigned date)
 *   upcoming   assigned, later in the queue
 *   locked     not assigned: browse only. Only the learner's manager or trainer can assign it.
 *
 * The course page of a trainee checks the learning path: a locked course answers 403 COURSE_LOCKED.
 * The dashboard (GET /users/me/dashboard) and the course ladder are retired (plan Section 2).
 */

const mongoose = require('mongoose');
const { Course, Enrollment, Module, Activity, User, Certificate } = require('../models');
const { COURSE_STATUS, ACTIVITY_TYPES, ENROLLMENT_STATUS, COURSE_CATEGORIES, COURSE_CATEGORY_LABELS, COURSE_LEVEL_LABELS } = require('../models/enums');
const { ApiError } = require('../utils/ApiError');
const { enrollmentLookups, toPublicEnrollment, trusted } = require('./enrollmentView');
const { requireCourseOpen } = require('./learningPath.service');
const { idOf } = require('./presenters');

const courseNotFound = () => new ApiError({ status: 404, code: 'COURSE_NOT_FOUND', message: 'This course does not exist.' });

/** { courseId: { chapterCount, activityCounts: { lesson, video, quiz, assignment, practical } } } for these courses. */
async function outlineNumbers(courseIds) {
  const ids = courseIds.map((id) => new mongoose.Types.ObjectId(String(id)));
  const [modules, activities] = await Promise.all([
    Module.aggregate([{ $match: { courseId: { $in: ids } } }, { $group: { _id: '$courseId', count: { $sum: 1 } } }]),
    Activity.aggregate([{ $match: { courseId: { $in: ids } } }, { $group: { _id: { courseId: '$courseId', type: '$type' }, count: { $sum: 1 } } }]),
  ]);
  const numbers = new Map(
    courseIds.map((id) => [String(id), { chapterCount: 0, activityCounts: Object.fromEntries(Object.values(ACTIVITY_TYPES).map((type) => [type, 0])) }]),
  );
  for (const row of modules) numbers.get(String(row._id)).chapterCount = row.count;
  for (const row of activities) numbers.get(String(row._id.courseId)).activityCounts[row._id.type] = row.count;
  return numbers;
}

/** The trainers of these courses as { id, name, jobTitle, avatarUrl }, by id. */
async function trainersOf(courses) {
  const people = await User.find({ _id: trusted(courses.map((course) => course.trainerId)) }).select('name jobTitle').lean();
  return new Map(people.map((person) => [String(person._id), { id: idOf(person), name: person.name, jobTitle: person.jobTitle, avatarUrl: null }]));
}

/** One course as the catalogue sends it, with the learner's enrollment (or null). */
function toCatalogCourse(course, enrollment, { numbers, trainers }) {
  const outline = numbers.get(String(course._id));
  return {
    id: idOf(course),
    title: course.title,
    categoryId: course.categoryId,
    categoryLabel: COURSE_CATEGORY_LABELS[course.categoryId] ?? course.categoryId,
    lessonCount: course.lessonCount,
    durationMinutes: course.durationMinutes,
    chapterCount: outline.chapterCount,
    activityCounts: outline.activityCounts,
    trainer: trainers.get(String(course.trainerId)) ?? null,
    certificateValidMonths: course.certificateValidMonths ?? null,
    description: course.description ?? '',
    level: course.level ?? null,
    levelLabel: COURSE_LEVEL_LABELS[course.level] ?? null,
    objectives: course.objectives ?? [],
    prerequisites: course.prerequisites ?? '',
    thumbnailFileId: idOf(course.thumbnailFileId),
    enrollment,
    pathStatus: null,
  };
}

/** Public enrollments in ladder order: completed (oldest first), then open by due date, assigned date, id. */
function sortForLadder(items) {
  const done = items.filter((item) => item.status === ENROLLMENT_STATUS.COMPLETED).sort((a, b) => a.completedAt.localeCompare(b.completedAt));
  const open = items
    .filter((item) => item.status !== ENROLLMENT_STATUS.COMPLETED)
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || (a.assignedAt ?? '').localeCompare(b.assignedAt ?? '') || a.id.localeCompare(b.id));
  return [...done, ...open];
}

/** Each course gets its pathStatus, in ladder order, then the courses nobody assigned by topic and title. */
function withPathStatus(items) {
  const ladder = sortForLadder(items.filter((item) => item.enrollment).map((item) => item.enrollment));
  const ladderIndex = new Map(ladder.map((enrollment, index) => [enrollment.course.id, index]));
  const currentId = ladder.find((enrollment) => enrollment.status !== ENROLLMENT_STATUS.COMPLETED)?.course.id ?? null;
  const topicIndex = new Map(COURSE_CATEGORIES.map((topic, index) => [topic, index]));
  return items
    .map((item) => {
      let pathStatus = 'locked';
      if (item.enrollment?.status === ENROLLMENT_STATUS.COMPLETED) pathStatus = 'completed';
      else if (item.id === currentId) pathStatus = 'current';
      else if (item.enrollment) pathStatus = 'upcoming';
      return { ...item, pathStatus };
    })
    .sort((a, b) => {
      const aIndex = ladderIndex.get(a.id) ?? Infinity;
      const bIndex = ladderIndex.get(b.id) ?? Infinity;
      if (aIndex !== bIndex) return aIndex - bIndex;
      return (topicIndex.get(a.categoryId) ?? 99) - (topicIndex.get(b.categoryId) ?? 99) || a.title.localeCompare(b.title);
    });
}

/** The user's public enrollments by course id. */
async function myEnrollments(user, now) {
  const rows = await Enrollment.find({ userId: user._id }).lean();
  const lookups = await enrollmentLookups(rows);
  return new Map(
    rows
      .map((row) => [String(row.courseId), toPublicEnrollment(row, lookups, now)])
      .filter(([, view]) => view),
  );
}

/**
 * GET /courses: every published course, and the courses the user has (also archived ones), in journey order.
 * 200: { items: [course], summary: { total, enrolled, completed, inProgress } }
 */
async function getCourseCatalog(user) {
  const now = new Date();
  const mine = await myEnrollments(user, now);
  const courses = await Course.find(
    mongoose.trusted({ $or: [{ status: COURSE_STATUS.PUBLISHED }, { _id: trusted([...mine.keys()]) }] }),
  ).lean();
  const context = { numbers: await outlineNumbers(courses.map((course) => course._id)), trainers: await trainersOf(courses) };
  const items = withPathStatus(courses.map((course) => toCatalogCourse(course, mine.get(String(course._id)) ?? null, context)));
  return {
    items,
    summary: {
      total: items.length,
      enrolled: items.filter((item) => item.enrollment).length,
      completed: items.filter((item) => item.pathStatus === 'completed').length,
      inProgress: items.filter((item) => item.enrollment?.status === ENROLLMENT_STATUS.IN_PROGRESS).length,
    },
  };
}

/**
 * GET /courses/:courseId: one course with its trainer, chapter outline and the user's enrollment.
 * A course that is not published is visible only to people who have it.
 * 200: { course, chapters: [{ id, title, order, isFinal, activities: [{ id, type, title, minutes }] }],
 *        enrollment, certificate, permissions: { canLearn, canOpenActivities, isCompleted } }
 * 403 COURSE_LOCKED (a trainee's path)   404 COURSE_NOT_FOUND
 */
async function getCourseDetails(user, courseId) {
  const course = mongoose.isValidObjectId(courseId) ? await Course.findById(courseId).lean() : null;
  if (!course) throw courseNotFound();
  const now = new Date();
  const enrollment = (await myEnrollments(user, now)).get(String(course._id)) ?? null;
  if (course.status !== COURSE_STATUS.PUBLISHED && !enrollment) throw courseNotFound();
  await requireCourseOpen(user, course._id, now);

  const [modules, activities, numbers, trainers, certificate] = await Promise.all([
    Module.find({ courseId: course._id }).sort({ order: 1 }).lean(),
    Activity.find({ courseId: course._id }).select('moduleId type title minutes order').sort({ order: 1 }).lean(),
    outlineNumbers([course._id]),
    trainersOf([course]),
    enrollment?.status === ENROLLMENT_STATUS.COMPLETED ? Certificate.findOne({ enrollmentId: enrollment.id }).lean() : null,
  ]);
  const isCompleted = enrollment?.status === ENROLLMENT_STATUS.COMPLETED;
  return {
    course: toCatalogCourse(course, enrollment, { numbers, trainers }),
    chapters: modules.map((module) => ({
      id: idOf(module),
      title: module.title,
      order: module.order,
      isFinal: Boolean(module.isFinal),
      activities: activities
        .filter((activity) => String(activity.moduleId) === String(module._id))
        .map((activity) => ({ id: idOf(activity), type: activity.type, title: activity.title, minutes: activity.minutes })),
    })),
    enrollment,
    // The certificate of a completed course as { id, issuedAt, expiresAt }, or null.
    certificate: certificate ? { id: idOf(certificate), issuedAt: certificate.issuedAt.toISOString(), expiresAt: certificate.expiresAt ? certificate.expiresAt.toISOString() : null } : null,
    // A completed course still opens its items, for review only (4.86).
    permissions: { canLearn: Boolean(enrollment), canOpenActivities: Boolean(enrollment), isCompleted },
  };
}

module.exports = { getCourseCatalog, getCourseDetails, outlineNumbers };
