/**
 * Supervision (Phase 8): the backend of client/src/services/supervisionService.js.
 *
 *   GET /supervision?departmentId&trainerId&courseId&status&search   getSupervision    the Trainees page
 *   GET /users/:userId/activity                                      getTraineeActivity the profile's Activity tab
 *   GET /trainer/overview                                            getTrainerOverview (trainers)
 *
 * Who is in the list: a manager sees the trainees of their team, a trainer their trainees, an
 * admin every trainee (access.service.js). Deactivated trainees stay in the list: their history counts.
 *
 * "Falling behind": an open course is overdue, or an open course had no activity for
 * fallingBehindIdleDays days (the admin's setting), counted from the last activity, else the
 * start date, else the assign date. The numbers are made here, never in pages.
 *
 * buildTraineeRows() loads everything for a list of trainees in a fixed number of queries, so the
 * workspace overview and the reports (report.service.js) use the same rows.
 */

const mongoose = require('mongoose');
const { User, Department, Course, Enrollment, Submission, ActivityProgress, Activity, TraineeResource, Settings } = require('../models');
const { ROLES, USER_STATUS, COURSE_STATUS, REVIEW_STATUS, ENROLLMENT_STATUS, LEARNER_STATUS, LEARNER_STATUS_LABELS, DUE_SOON_DAYS, ACTIVITY_TYPE_LABELS } = require('../models/enums');
const { env } = require('../config/env');
const { ApiError } = require('../utils/ApiError');
const { calendarDaysBetween } = require('../utils/dates');
const { peopleScopeFilter, findVisibleUser } = require('./access.service');
const { toPublicEnrollment, trusted } = require('./enrollmentView');
const { loadPathData, buildPathState } = require('./learningPath.service');
const { idOf, iso, nameRef } = require('./presenters');

const DAY_MS = 24 * 60 * 60 * 1000;

/** The trainees this viewer supervises (active and deactivated), or 403 for other roles. */
async function supervisedTrainees(viewer) {
  if (![ROLES.MANAGER, ROLES.TRAINER, ROLES.ADMIN].includes(viewer.role)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only managers, trainers and admins can see trainee progress.' });
  }
  return User.find({ ...peopleScopeFilter(viewer), role: ROLES.EMPLOYEE }).collation({ locale: 'en' }).sort({ name: 1 });
}

/**
 * How a trainee is doing, from their public enrollments (the mock's learnerStatusOf).
 * Returns { status, reason }.
 */
function learnerStatusOf(items, now, idleDays) {
  const open = items.filter((item) => item.status !== ENROLLMENT_STATUS.COMPLETED);
  if (items.length === 0) return { status: LEARNER_STATUS.NO_COURSES, reason: null };
  if (open.length === 0) return { status: LEARNER_STATUS.COMPLETED, reason: null };
  const overdue = open.find((item) => item.isOverdue);
  if (overdue) return { status: LEARNER_STATUS.FALLING_BEHIND, reason: `${overdue.course.title} is overdue` };
  const idle = open.find((item) => {
    // The last sign of life: the last activity, else the start date, else the assign date.
    const since = item.lastActivityAt ?? item.startDate ?? item.assignedAt;
    // A course that starts in the future is not idle.
    if (!since || new Date(since) > now) return false;
    return now - new Date(since) > idleDays * DAY_MS;
  });
  if (idle) return { status: LEARNER_STATUS.FALLING_BEHIND, reason: `No activity in ${idle.course.title} for ${idleDays}+ days` };
  if (open.some((item) => item.status === ENROLLMENT_STATUS.IN_PROGRESS)) return { status: LEARNER_STATUS.LEARNING, reason: null };
  return { status: LEARNER_STATUS.NOT_STARTED, reason: null };
}

/**
 * The directory rows of these trainees (the mock's toTraineeRow), in a fixed number of queries.
 * Returns { rows, data } — each row keeps `courseIds` and `enrollments` (the public items) for the
 * callers; strip them with publicRow() before sending.
 */
async function buildTraineeRows(people, now = new Date()) {
  if (people.length === 0) return { rows: [], data: null };
  const ids = people.map((person) => person._id);
  const [data, pending, settings, departments, refs] = await Promise.all([
    loadPathData(people),
    Submission.aggregate([{ $match: { userId: { $in: ids }, status: REVIEW_STATUS.PENDING } }, { $group: { _id: '$userId', count: { $sum: 1 } } }]),
    Settings.getSettings(),
    Department.find({ _id: trusted(people.map((person) => person.departmentId)) }).select('name').lean(),
    User.find({ _id: trusted(people.flatMap((person) => [person.managerId, person.trainerId])) }).select('name').lean(),
  ]);
  const pendingOf = new Map(pending.map((row) => [String(row._id), row.count]));
  const departmentOf = new Map(departments.map((row) => [String(row._id), row]));
  const refOf = new Map(refs.map((row) => [String(row._id), row]));
  const idleDays = settings.fallingBehindIdleDays;

  const rows = people.map((person) => {
    const id = idOf(person);
    const items = (data.enrollments.get(id) ?? []).map((row) => toPublicEnrollment(row, data.lookups, now)).filter(Boolean);
    const open = items.filter((item) => item.status !== ENROLLMENT_STATUS.COMPLETED);
    // Overall progress: lessons done out of all lessons of the assigned courses.
    const totalLessons = items.reduce((sum, item) => sum + item.course.lessonCount, 0);
    const doneLessons = items.reduce((sum, item) => sum + Math.min(item.completedLessonCount, item.course.lessonCount), 0);
    const { status, reason } = learnerStatusOf(items, now, idleDays);
    const path = buildPathState(person, data, now);
    const lastActivityAt = items.reduce((latest, item) => (item.lastActivityAt && (!latest || item.lastActivityAt > latest) ? item.lastActivityAt : latest), null);
    return {
      id,
      name: person.name,
      email: person.email,
      employeeId: person.employeeId ?? null,
      jobTitle: person.jobTitle ?? '',
      accountStatus: person.status,
      department: nameRef(departmentOf.get(String(person.departmentId))),
      manager: nameRef(refOf.get(String(person.managerId))),
      trainer: nameRef(refOf.get(String(person.trainerId))),
      activeCourses: open.length,
      completedCourses: items.length - open.length,
      totalCourses: items.length,
      overdueCourses: items.filter((item) => item.isOverdue).length,
      progressPercent: totalLessons === 0 ? 0 : Math.round((doneLessons / totalLessons) * 100),
      // Lessons and assessments still to do in the open courses, and work waiting for review.
      pendingTasks: open.reduce((sum, item) => sum + Math.max(0, item.course.lessonCount - item.completedLessonCount), 0),
      pendingReviews: pendingOf.get(id) ?? 0,
      status,
      statusLabel: LEARNER_STATUS_LABELS[status],
      statusReason: reason,
      lastActivityAt,
      currentCourse: path.current ? { id: path.current.course.id, title: path.current.course.title } : null,
      pathCompleted: path.completedCount,
      pathTotal: path.total,
      // For the callers only (publicRow() removes them).
      courseIds: items.map((item) => item.course.id),
      enrollments: items,
      departmentId: person.departmentId ? String(person.departmentId) : null,
      trainerId: person.trainerId ? String(person.trainerId) : null,
    };
  });
  return { rows, data };
}

/** A row without the fields that are only for the services. */
function publicRow({ courseIds, enrollments, departmentId, trainerId, ...row }) {
  return row;
}

/** The deadlines of these rows: open courses due within `days` days (or overdue), nearest first. */
function deadlinesOf(rows, now, days, { courseId = '' } = {}) {
  return rows
    .flatMap((row) => row.enrollments.map((item) => ({ row, item })))
    .filter(({ item }) => item.status !== ENROLLMENT_STATUS.COMPLETED && item.dueDate && (!courseId || item.course.id === courseId))
    .filter(({ item }) => calendarDaysBetween(item.dueDate, now, env.APP_TIMEZONE) <= days)
    .sort((a, b) => a.item.dueDate.localeCompare(b.item.dueDate))
    .map(({ row, item }) => ({
      id: item.id,
      trainee: { id: row.id, name: row.name },
      course: { id: item.course.id, title: item.course.title },
      dueDate: item.dueDate,
      isOverdue: item.isOverdue,
      progressPercent: item.progressPercent,
    }));
}

/** The values that occur in these rows, as { id, name } options sorted by name. */
function optionsOf(list) {
  return [...new Map(list.filter(Boolean).map((entry) => [entry.id, entry])).values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The course options of these rows. */
async function courseOptionsOf(rows) {
  const ids = [...new Set(rows.flatMap((row) => row.courseIds))];
  const courses = await Course.find({ _id: trusted(ids) }).select('title').lean();
  return optionsOf(courses.map((course) => ({ id: idOf(course), name: course.title })));
}

/** The filters of the Trainees and Reports pages, applied to rows. */
function filterRows(rows, { departmentId = '', trainerId = '', courseId = '', status = '', search = '' } = {}) {
  const text = String(search).trim().toLowerCase();
  return rows
    .filter((row) => !departmentId || row.departmentId === departmentId)
    .filter((row) => !trainerId || row.trainerId === trainerId)
    .filter((row) => !courseId || row.courseIds.includes(courseId))
    .filter((row) => !status || row.status === status)
    .filter((row) => !text || [row.name, row.email, row.employeeId ?? '', row.jobTitle].some((value) => value.toLowerCase().includes(text)));
}

/**
 * GET /supervision?departmentId=&trainerId=&courseId=&status=&search=
 * 200: { totals: { trainees, activelyLearning, fallingBehind, completed, pendingAssessments, upcomingDeadlines },
 *        items: [trainee row], upcomingDeadlines: [{ id, trainee, course, dueDate, isOverdue, progressPercent }],
 *        filters: { departments, trainers, courses } }
 * The totals count the filtered list. 403 FORBIDDEN (trainees)
 */
async function getSupervision(viewer, filters = {}) {
  const now = new Date();
  const { rows: everyone } = await buildTraineeRows(await supervisedTrainees(viewer), now);
  const items = filterRows(everyone, filters);
  const deadlines = deadlinesOf(items, now, DUE_SOON_DAYS, { courseId: filters.courseId });
  const count = (status) => items.filter((row) => row.status === status).length;
  return {
    totals: {
      trainees: items.length,
      activelyLearning: count(LEARNER_STATUS.LEARNING),
      fallingBehind: count(LEARNER_STATUS.FALLING_BEHIND),
      completed: count(LEARNER_STATUS.COMPLETED),
      pendingAssessments: items.reduce((sum, row) => sum + row.pendingReviews, 0),
      upcomingDeadlines: deadlines.filter((deadline) => !deadline.isOverdue).length,
    },
    items: items.map(publicRow),
    upcomingDeadlines: deadlines.slice(0, 10),
    filters: {
      departments: optionsOf(everyone.map((row) => row.department)),
      trainers: optionsOf(everyone.map((row) => row.trainer)),
      courses: await courseOptionsOf(everyone),
    },
  };
}

/**
 * GET /users/:userId/activity
 * The trainee's history, newest first: courses assigned and completed, activities completed,
 * work handed in and reviewed, resources added and opened.
 * 200: { items: [{ id, type, at, title, detail }] }   404 USER_NOT_FOUND (also outside the scope)
 */
async function getTraineeActivity(viewer, userId) {
  const person = await findVisibleUser(viewer, userId);
  const [enrollments, progress, submissions, resources] = await Promise.all([
    Enrollment.find({ userId: person._id }).lean(),
    ActivityProgress.find({ userId: person._id, completedAt: mongoose.trusted({ $ne: null }) }).lean(),
    Submission.find({ userId: person._id }).lean(),
    TraineeResource.find({ traineeId: person._id }).lean(),
  ]);
  const courseIds = [...enrollments, ...progress, ...submissions].map((row) => row.courseId);
  const [courses, activities, people] = await Promise.all([
    Course.find({ _id: trusted(courseIds) }).select('title').lean(),
    Activity.find({ _id: trusted([...progress, ...submissions].map((row) => row.activityId)) }).select('title type').lean(),
    User.find({ _id: trusted([...enrollments.map((row) => row.assignedById), ...submissions.map((row) => row.reviewedById), ...resources.map((row) => row.addedById)]) })
      .select('name')
      .lean(),
  ]);
  const byId = (list) => new Map(list.map((row) => [String(row._id), row]));
  const courseOf = byId(courses);
  const activityOf = byId(activities);
  const personOf = byId(people);
  const courseTitle = (id) => courseOf.get(String(id))?.title ?? 'Deleted course';
  const nameOf = (id) => personOf.get(String(id))?.name ?? null;

  const items = [];
  for (const row of enrollments) {
    if (row.assignedAt) {
      items.push({ id: `assigned-${row._id}`, type: 'assigned', at: iso(row.assignedAt), title: `Assigned ${courseTitle(row.courseId)}`, detail: nameOf(row.assignedById) ? `By ${nameOf(row.assignedById)}` : 'Mandatory' });
    }
    if (row.completedAt) {
      items.push({
        id: `completed-${row._id}`,
        type: 'course-completed',
        at: iso(row.completedAt),
        title: `Completed ${courseTitle(row.courseId)}`,
        detail: typeof row.quizScore === 'number' ? `Average score ${row.quizScore}%` : '',
      });
    }
  }
  for (const row of progress) {
    const activity = activityOf.get(String(row.activityId));
    items.push({
      id: `activity-${row.courseId}-${row.activityId}`,
      type: 'activity',
      at: iso(row.completedAt),
      title: `${ACTIVITY_TYPE_LABELS[activity?.type] ?? 'Activity'}: ${activity?.title ?? 'Deleted item'}`,
      detail: `${courseTitle(row.courseId)}${typeof row.score === 'number' ? ` · ${row.score}%` : ''}`,
    });
  }
  for (const row of submissions) {
    const title = row.snapshot?.title ?? activityOf.get(String(row.activityId))?.title ?? 'Deleted item';
    items.push({ id: `submitted-${row._id}`, type: 'submitted', at: iso(row.submittedAt), title: `Handed in ${title}`, detail: `${courseTitle(row.courseId)} · attempt ${row.attempt}` });
    if (row.reviewedAt) {
      const passed = row.status === REVIEW_STATUS.PASSED;
      items.push({
        id: `reviewed-${row._id}`,
        type: passed ? 'review-passed' : 'review-returned',
        at: iso(row.reviewedAt),
        title: `${passed ? 'Passed' : 'Returned'}: ${title}`,
        detail: `${row.marks} of ${row.maxMarks} marks · by ${nameOf(row.reviewedById) ?? 'trainer'}`,
      });
    }
  }
  for (const row of resources) {
    items.push({ id: `resource-${row._id}`, type: 'resource-added', at: iso(row.createdAt), title: `Resource added: ${row.title}`, detail: `By ${nameOf(row.addedById) ?? 'someone'}` });
    if (row.openedAt) items.push({ id: `opened-${row._id}`, type: 'resource-opened', at: iso(row.openedAt), title: `Opened ${row.title}`, detail: '' });
  }
  return { items: items.filter((item) => item.at).sort((a, b) => b.at.localeCompare(a.at)) };
}

/**
 * GET /trainer/overview
 * 200: { courses: { total, draft, published, archived }, trainees, assignedTrainees, pendingSubmissions,
 *        fallingBehind: [trainee row], recentCourses: [{ id, title, status, updatedAt, lessonCount }] }
 * 403 FORBIDDEN (not a trainer)
 */
async function getTrainerOverview(viewer) {
  if (viewer.role !== ROLES.TRAINER) throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only trainers have this overview.' });
  const now = new Date();
  const mine = await Course.find({ trainerId: viewer._id }).select('title status updatedAt lessonCount').lean();
  const mineIds = mine.map((course) => course._id);
  const myTrainees = await User.find({ role: ROLES.EMPLOYEE, trainerId: viewer._id, status: USER_STATUS.ACTIVE }).select('_id').lean();
  const [assigned, pendingSubmissions, { rows }] = await Promise.all([
    Enrollment.distinct('userId', { courseId: trusted(mineIds) }),
    // sanitizeFilter: the whole filter with $or, and each $in inside it, must be marked trusted.
    Submission.countDocuments(
      mongoose.trusted({ status: REVIEW_STATUS.PENDING, $or: [{ courseId: trusted(mineIds) }, { userId: trusted(myTrainees.map((row) => row._id)) }] }),
    ),
    buildTraineeRows(await supervisedTrainees(viewer), now),
  ]);
  const count = (status) => mine.filter((course) => course.status === status).length;
  return {
    courses: { total: mine.length, draft: count(COURSE_STATUS.DRAFT), published: count(COURSE_STATUS.PUBLISHED), archived: count(COURSE_STATUS.ARCHIVED) },
    trainees: rows.length,
    assignedTrainees: assigned.length,
    pendingSubmissions,
    fallingBehind: rows.filter((row) => row.status === LEARNER_STATUS.FALLING_BEHIND).map(publicRow),
    recentCourses: [...mine]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 5)
      .map((course) => ({ id: idOf(course), title: course.title, status: course.status, updatedAt: iso(course.updatedAt), lessonCount: course.lessonCount })),
  };
}

module.exports = {
  supervisedTrainees,
  learnerStatusOf,
  buildTraineeRows,
  publicRow,
  deadlinesOf,
  optionsOf,
  courseOptionsOf,
  filterRows,
  getSupervision,
  getTraineeActivity,
  getTrainerOverview,
};
