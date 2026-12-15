/**
 * The reminder job (Phase 8, plan Section 6.1: the dueSoon and overdue emails).
 *
 * For every open course assignment of an active trainee:
 *   - due within DUE_SOON_DAYS days (today counts)  → one "due soon" notification and email
 *   - past its due date                             → one "overdue" notification and email
 * "One" means once per assignment and due date: the notification key holds both, so the job can
 * run every hour without sending twice, and a new due date gets its own reminders.
 * Days are calendar days in APP_TIMEZONE, the same rule as the pages (isOverdue, isDueSoon).
 */

const mongoose = require('mongoose');
const { Enrollment, User, Course } = require('../models');
const { ROLES, USER_STATUS, DUE_SOON_DAYS, NOTIFICATION_TYPES } = require('../models/enums');
const { env } = require('../config/env');
const { calendarDaysBetween } = require('../utils/dates');
const { trusted } = require('../services/enrollmentView');
const { notify } = require('../services/notification.service');

const DAY_MS = 24 * 60 * 60 * 1000;

/** The unique key of one reminder. */
const keyOf = (type, enrollment) => `${type}:${enrollment._id}:${enrollment.dueDate.toISOString()}`;

/** Sends the reminders that are due now. Returns { dueSoon, overdue } (the number sent). */
async function runDueReminders({ now = new Date() } = {}) {
  // Everything due up to a little after the "due soon" window; the exact check is in calendar days below.
  const horizon = new Date(now.getTime() + (DUE_SOON_DAYS + 2) * DAY_MS);
  const rows = await Enrollment.find({ completedAt: null, dueDate: mongoose.trusted({ $ne: null, $lte: horizon }) }).lean();
  if (rows.length === 0) return { dueSoon: 0, overdue: 0 };
  const [people, courses] = await Promise.all([
    User.find({ _id: trusted(rows.map((row) => row.userId)), role: ROLES.EMPLOYEE, status: USER_STATUS.ACTIVE }).select('name email status role'),
    Course.find({ _id: trusted(rows.map((row) => row.courseId)) }).select('title').lean(),
  ]);
  const personOf = new Map(people.map((person) => [String(person._id), person]));
  const courseOf = new Map(courses.map((course) => [String(course._id), course]));

  const counts = { dueSoon: 0, overdue: 0 };
  for (const row of rows) {
    const person = personOf.get(String(row.userId));
    const course = courseOf.get(String(row.courseId));
    if (!person || !course) continue;
    const daysLeft = calendarDaysBetween(row.dueDate, now, env.APP_TIMEZONE);
    const data = { courseTitle: course.title, courseId: String(course._id), dueDate: row.dueDate, daysLeft };
    if (daysLeft < 0) {
      const saved = await notify({
        user: person,
        type: NOTIFICATION_TYPES.OVERDUE,
        title: `Overdue: ${course.title}`,
        body: 'This course passed its due date and is not complete yet.',
        link: `/courses/${course._id}`,
        key: keyOf(NOTIFICATION_TYPES.OVERDUE, row),
        email: { template: 'overdue', data },
      });
      if (saved) counts.overdue += 1;
    } else if (daysLeft <= DUE_SOON_DAYS) {
      const when = daysLeft === 0 ? 'today' : daysLeft === 1 ? 'tomorrow' : `in ${daysLeft} days`;
      const saved = await notify({
        user: person,
        type: NOTIFICATION_TYPES.DUE_SOON,
        title: `Due ${when}: ${course.title}`,
        body: `This course is due ${when}.`,
        link: `/courses/${course._id}`,
        key: keyOf(NOTIFICATION_TYPES.DUE_SOON, row),
        email: { template: 'dueSoon', data },
      });
      if (saved) counts.dueSoon += 1;
    }
  }
  return counts;
}

module.exports = { runDueReminders };
