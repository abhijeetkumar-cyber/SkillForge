/**
 * The public shape of an enrollment: the mock's profileService.toPublicEnrollment().
 * Every list that shows a course assignment (assignments, paths, the catalogue, the
 * workspace) sends this shape, so every page shows the same numbers.
 *
 * Use it in two steps, so a list of 200 rows costs 2 queries, not 400:
 *   const lookups = await enrollmentLookups(rows);
 *   rows.map((row) => toPublicEnrollment(row, lookups, now))
 */

const mongoose = require('mongoose');
const { Course, User } = require('../models');
const { ENROLLMENT_STATUS, DUE_SOON_DAYS } = require('../models/enums');
const { env } = require('../config/env');
const { calendarDaysBetween } = require('../utils/dates');
const { idOf, iso, nameRef } = require('./presenters');

const trusted = (ids) => mongoose.trusted({ $in: [...new Set(ids.filter(Boolean).map(String))] });

/** { id, name, role } of a user, or null. "Assigned by" says whether a manager, trainer or admin gave the course. */
const personRef = (person) => (person ? { id: idOf(person), name: person.name, role: person.role } : null);

/** The status worked out from the progress fields (never stored). */
function statusOf(row) {
  if (row.completedAt) return ENROLLMENT_STATUS.COMPLETED;
  return row.completedLessonCount > 0 ? ENROLLMENT_STATUS.IN_PROGRESS : ENROLLMENT_STATUS.NOT_STARTED;
}

/**
 * The courses (with their trainers) and the people who assigned them, for these rows.
 * Pass `courses` when the caller already loaded them.
 */
async function enrollmentLookups(rows, { courses = null } = {}) {
  const courseList = courses ?? (await Course.find({ _id: trusted(rows.map((row) => row.courseId)) }).lean());
  const people = await User.find({ _id: trusted([...rows.map((row) => row.assignedById), ...courseList.map((course) => course.trainerId)]) })
    .select('name role')
    .lean();
  return {
    courses: new Map(courseList.map((course) => [String(course._id), course])),
    people: new Map(people.map((person) => [String(person._id), person])),
  };
}

/** One enrollment as the API sends it, or null when its course no longer exists. */
function toPublicEnrollment(row, { courses, people }, now = new Date()) {
  const course = courses.get(String(row.courseId));
  if (!course) return null;
  const isCompleted = Boolean(row.completedAt);
  // Calendar days to the due date in the company's time zone; negative: the date has passed.
  const daysLeft = row.dueDate ? calendarDaysBetween(row.dueDate, now, env.APP_TIMEZONE) : null;
  return {
    id: idOf(row),
    course: {
      id: idOf(course),
      title: course.title,
      categoryId: course.categoryId,
      lessonCount: course.lessonCount,
      durationMinutes: course.durationMinutes,
      trainer: nameRef(people.get(String(course.trainerId))),
    },
    source: row.source,
    assignedBy: personRef(row.assignedById ? people.get(String(row.assignedById)) : null),
    assignedAt: iso(row.assignedAt),
    dueDate: iso(row.dueDate),
    status: statusOf(row),
    isOverdue: !isCompleted && daysLeft !== null && daysLeft < 0,
    isDueSoon: !isCompleted && daysLeft !== null && daysLeft >= 0 && daysLeft <= DUE_SOON_DAYS,
    completedLessonCount: row.completedLessonCount,
    // A completed course is 100, even when its trainer added activities after the trainee finished.
    progressPercent: isCompleted ? 100 : course.lessonCount === 0 ? 0 : Math.round((row.completedLessonCount / course.lessonCount) * 100),
    awaitingReview: Boolean(row.awaitingReview) && !isCompleted,
    startDate: iso(row.startDate),
    priority: row.priority ?? 'normal',
    instructions: row.instructions ?? '',
    startedAt: iso(row.startedAt),
    completedAt: iso(row.completedAt),
    lastActivityAt: iso(row.lastActivityAt),
    quizScore: row.quizScore ?? null,
  };
}

/** The summary numbers of a list of public enrollments. */
function summaryOf(items) {
  const count = (test) => items.filter(test).length;
  return {
    total: items.length,
    notStarted: count((item) => item.status === ENROLLMENT_STATUS.NOT_STARTED),
    inProgress: count((item) => item.status === ENROLLMENT_STATUS.IN_PROGRESS),
    completed: count((item) => item.status === ENROLLMENT_STATUS.COMPLETED),
    overdue: count((item) => item.isOverdue),
  };
}

module.exports = { statusOf, enrollmentLookups, toPublicEnrollment, summaryOf, personRef, trusted };
