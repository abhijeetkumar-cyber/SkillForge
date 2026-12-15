/**
 * Request schemas of course assignments and learning paths (Phase 6): the rules and messages
 * of client/src/schemas/enrollmentSchemas.js, pathSchemas.js and groupSchemas.js
 * (groupAssignSchema), written again for the backend (ADR-011 §5).
 *
 * Dates come from <input type="date"> as "YYYY-MM-DD", or empty. "Today" is today in the
 * company's time zone (APP_TIMEZONE), not in the server's.
 */

const { z } = require('./common');
const { env } = require('../config/env');
const { ASSIGNMENT_PRIORITIES, UNLOCK_MODES, ENROLLMENT_STATUS } = require('../models/enums');
const { isDateText, todayText } = require('../utils/dates');

const emptyToNull = (value) => (value === '' || value === undefined ? null : value);

/** An optional calendar date ("YYYY-MM-DD"). */
const optionalDate = z.preprocess(emptyToNull, z.string({ error: 'Enter a valid date.' }).refine(isDateText, 'Enter a valid date.').nullable());

/** An optional date that is today or later (the assign forms). */
const optionalFutureDate = z.preprocess(
  emptyToNull,
  z
    .string({ error: 'Enter a valid date.' })
    .refine(isDateText, 'Enter a valid date.')
    .refine((value) => value >= todayText(env.APP_TIMEZONE), 'Pick today or a later date.')
    .nullable(),
);

const priority = z.enum(ASSIGNMENT_PRIORITIES, { error: 'Choose a priority.' }).default('normal');
const instructions = z.string({ error: 'Use 1000 characters or fewer.' }).trim().max(1000, 'Use 1000 characters or fewer.').default('');
const courseId = z.string({ error: 'Choose a course.' }).trim().min(1, 'Choose a course.').max(64, 'Choose a course.');
const traineeIds = (max, maxMessage) =>
  z
    .array(z.string().trim().min(1).max(64), { error: 'Choose at least one trainee.' })
    .min(1, 'Choose at least one trainee.')
    .max(max, maxMessage);

/** The due date is on or after the start date (only checked when both dates are valid). */
const datesInOrder = (message) => [
  (values) => !values.startDate || !values.dueDate || values.dueDate >= values.startDate,
  { error: message, path: ['dueDate'] },
];

/** POST /users/:userId/enrollments: the "Add Course" form of one trainee. */
const assignBody = z
  .strictObject({ courseId, startDate: optionalFutureDate, dueDate: optionalFutureDate, priority, instructions })
  .refine(...datesInOrder('Pick a due date on or after the start date.'));

/** POST /enrollments/bulk: the "Assign Course" form (one course, several trainees). */
const bulkAssignBody = z
  .strictObject({
    courseId,
    traineeIds: traineeIds(200, 'Assign to 200 trainees or fewer at a time.'),
    startDate: optionalFutureDate,
    dueDate: optionalFutureDate,
    priority,
    instructions,
  })
  .refine(...datesInOrder('Pick a due date on or after the start date.'));

/** POST /groups/:id/assignments: courses in order, each with its dates and note, for chosen members. */
const groupAssignBody = z.strictObject({
  courses: z
    .array(
      z
        .strictObject({ courseId, startDate: optionalDate, dueDate: optionalDate, instructions })
        .refine(...datesInOrder('The deadline must be on or after the start date.')),
      { error: 'Choose at least one course.' },
    )
    .min(1, 'Choose at least one course.')
    .max(30, 'Assign 30 courses or fewer at a time.'),
  priority,
  traineeIds: traineeIds(200, 'A group has 200 members or fewer.'),
});

/** One course of a learning path. */
const pathEntry = z
  .strictObject({
    id: z.string().max(64).default(''),
    courseId,
    priority,
    startDate: optionalDate,
    dueDate: optionalDate,
    instructions,
    unlock: z.enum(Object.values(UNLOCK_MODES), { error: 'Choose when the course opens.' }).default(UNLOCK_MODES.PREVIOUS),
    prerequisiteCourseIds: z.array(z.string().max(64)).max(60).default([]),
  })
  .refine(...datesInOrder('The deadline must be on or after the start date.'))
  .refine((entry) => entry.unlock !== UNLOCK_MODES.CUSTOM || entry.prerequisiteCourseIds.length > 0, {
    error: 'Choose at least one course that must come first.',
    path: ['prerequisiteCourseIds'],
  });

/** PUT /users/:id/learning-path/draft: the whole path. */
const pathBody = z.strictObject({
  name: z.string({ error: 'Enter a path name (3 characters or more).' }).trim().min(3, 'Enter a path name (3 characters or more).').max(120, 'Use 120 characters or fewer.'),
  description: z.string().trim().max(1000, 'Use 1000 characters or fewer.').default(''),
  goals: z.string().trim().max(2000, 'Use 2000 characters or fewer.').default(''),
  entries: z.array(pathEntry, { error: 'A path has 60 courses or fewer.' }).max(60, 'A path has 60 courses or fewer.'),
});

const search = z.string().max(100, 'Use 100 characters or fewer.').default('');

/** GET /assignments?search=&courseId=&groupId=&status= */
const assignmentListQuery = z.object({
  search,
  courseId: z.string().max(64).default(''),
  groupId: z.string().max(64).default(''),
  status: z.enum(['', ...Object.values(ENROLLMENT_STATUS), 'overdue'], { error: 'Choose a status.' }).default(''),
});

/** GET /learning-paths?search= */
const pathListQuery = z.object({ search });

/** GET /workspace/catalogue?search=&categoryId= */
const catalogueQuery = z.object({ search, categoryId: z.string().max(64).default('') });

module.exports = { assignBody, bulkAssignBody, groupAssignBody, pathBody, assignmentListQuery, pathListQuery, catalogueQuery };
