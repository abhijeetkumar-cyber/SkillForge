/**
 * Reports (Phase 8): the backend of client/src/services/reportService.js.
 *
 *   GET /reports?departmentId&trainerId&courseId&status   getReports   staff
 *
 * Tables only (no charts); the page downloads each table as a CSV file in the browser.
 * Scope: an admin sees every trainee, a manager their team, a trainer their trainees.
 * The trainee rows are the supervision rows (supervision.service.js), so the Reports page and
 * the Trainees page always show the same numbers.
 */

const { Department, Course, User, Submission } = require('../models');
const { ROLES, REVIEW_STATUS, LEARNER_STATUS, LEARNER_STATUS_LABELS } = require('../models/enums');
const { ApiError } = require('../utils/ApiError');
const { trusted } = require('./enrollmentView');
const { supervisedTrainees, buildTraineeRows, filterRows, optionsOf, courseOptionsOf } = require('./supervision.service');
const { idOf } = require('./presenters');

/** The percent of part in whole, rounded; 0 when whole is 0. */
const percent = (part, whole) => (whole === 0 ? 0 : Math.round((part / whole) * 100));

/**
 * GET /reports?departmentId=&trainerId=&courseId=&status=
 * 200: { totals: { trainees, assigned, completed, completionPercent, overdue, fallingBehind, pendingReviews },
 *        trainees, courses, departments, trainers, filters: { departments, trainers, courses, statuses } }
 * 403 FORBIDDEN (trainees)
 */
async function getReports(viewer, filters = {}) {
  if (![ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER].includes(viewer.role)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only staff can see reports.' });
  }
  const now = new Date();
  // Every trainee in scope (active and deactivated: history counts).
  const { rows: everyone } = await buildTraineeRows(await supervisedTrainees(viewer), now);
  const chosen = filterRows(everyone, { ...filters, search: '' });
  const ids = chosen.map((row) => row.id);
  // The course assignments of the chosen people (one course when the course filter is set).
  const items = chosen.flatMap((row) => row.enrollments.filter((item) => !filters.courseId || item.course.id === filters.courseId).map((item) => ({ row, item })));
  const [pending, departments, courses, trainers] = await Promise.all([
    Submission.find({ userId: trusted(ids), status: REVIEW_STATUS.PENDING }).select('userId').lean(),
    Department.find({ _id: trusted(chosen.map((row) => row.departmentId)) }).collation({ locale: 'en' }).sort({ name: 1 }).lean(),
    Course.find({ _id: trusted(items.map(({ item }) => item.course.id)) }).select('title').lean(),
    User.find({ _id: trusted(chosen.map((row) => row.trainerId)) }).select('name').lean(),
  ]);

  // One row per course.
  const courseRows = courses
    .map((course) => {
      const list = items.filter(({ item }) => item.course.id === idOf(course)).map(({ item }) => item);
      const completed = list.filter((item) => item.completedAt).length;
      const started = list.filter((item) => !item.completedAt && (item.startedAt || item.completedLessonCount > 0)).length;
      const scores = list.map((item) => item.quizScore).filter((score) => typeof score === 'number');
      return {
        id: idOf(course),
        title: course.title,
        assigned: list.length,
        completed,
        inProgress: started,
        notStarted: list.length - completed - started,
        overdue: list.filter((item) => item.isOverdue).length,
        completionPercent: percent(completed, list.length),
        averageScore: scores.length === 0 ? null : Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length),
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));

  /** The numbers of a group of people (a department or a trainer's trainees). */
  const groupNumbers = (people) => {
    const list = items.filter(({ row }) => people.includes(row)).map(({ item }) => item);
    const completed = list.filter((item) => item.completedAt).length;
    return { list, completed };
  };

  // One row per department of the chosen people.
  const departmentRows = departments.map((department) => {
    const people = chosen.filter((row) => row.departmentId === idOf(department));
    const { list, completed } = groupNumbers(people);
    return { id: idOf(department), name: department.name, trainees: people.length, assigned: list.length, completed, overdue: list.filter((item) => item.isOverdue).length, completionPercent: percent(completed, list.length) };
  });

  // One row per trainer of the chosen people.
  const pendingOf = (people) => pending.filter((submission) => people.some((row) => row.id === String(submission.userId))).length;
  const trainerRows = trainers
    .map((trainer) => {
      const people = chosen.filter((row) => row.trainerId === idOf(trainer));
      const { list, completed } = groupNumbers(people);
      return {
        id: idOf(trainer),
        name: trainer.name,
        trainees: people.length,
        fallingBehind: people.filter((row) => row.status === LEARNER_STATUS.FALLING_BEHIND).length,
        pendingReviews: pendingOf(people),
        completionPercent: percent(completed, list.length),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const completed = items.filter(({ item }) => item.completedAt).length;
  return {
    totals: {
      trainees: chosen.length,
      assigned: items.length,
      completed,
      completionPercent: percent(completed, items.length),
      overdue: items.filter(({ item }) => item.isOverdue).length,
      fallingBehind: chosen.filter((row) => row.status === LEARNER_STATUS.FALLING_BEHIND).length,
      pendingReviews: pending.length,
    },
    trainees: chosen.map((row) => ({
      id: row.id,
      name: row.name,
      department: row.department,
      trainer: row.trainer,
      manager: row.manager,
      totalCourses: row.totalCourses,
      completedCourses: row.completedCourses,
      overdueCourses: row.overdueCourses,
      progressPercent: row.progressPercent,
      pendingReviews: row.pendingReviews,
      status: row.status,
      statusLabel: row.statusLabel,
      lastActivityAt: row.lastActivityAt,
    })),
    courses: courseRows,
    departments: departmentRows,
    trainers: trainerRows,
    filters: {
      departments: optionsOf(everyone.map((row) => row.department)),
      trainers: optionsOf(everyone.map((row) => row.trainer)),
      courses: await courseOptionsOf(everyone),
      statuses: Object.values(LEARNER_STATUS).map((value) => ({ id: value, name: LEARNER_STATUS_LABELS[value] })),
    },
  };
}

module.exports = { getReports };
