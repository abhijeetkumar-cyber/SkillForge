/**
 * Query schemas of supervision, reports and notifications (Phase 8): the filters of
 * client/src/pages/workspace/TraineesPage.jsx and ReportsPage.jsx, checked again on the backend.
 * An unknown id in a filter is not an error: it matches nobody (the page shows an empty table).
 */

const { z } = require('./common');
const { LEARNER_STATUS } = require('../models/enums');

const id = z.string().trim().max(64).default('');
const status = z.enum(['', ...Object.values(LEARNER_STATUS)], { error: 'Choose a status.' }).default('');

/** GET /supervision?departmentId=&trainerId=&courseId=&status=&search= */
const supervisionQuery = z.object({ departmentId: id, trainerId: id, courseId: id, status, search: z.string().trim().max(100).default('') });

/** GET /reports?departmentId=&trainerId=&courseId=&status= */
const reportQuery = z.object({ departmentId: id, trainerId: id, courseId: id, status });

/** GET /notifications?status=unread|all&cursor=&limit= */
const notificationListQuery = z.object({
  status: z.enum(['all', 'unread'], { error: 'Choose all or unread.' }).default('all'),
  cursor: z
    .string()
    .trim()
    .default('')
    .refine((value) => value === '' || /^[a-f\d]{24}$/i.test(value), 'Use the nextCursor of the page before.'),
  limit: z.coerce.number({ error: 'Use a number from 1 to 50.' }).int('Use a number from 1 to 50.').min(1, 'Use a number from 1 to 50.').max(50, 'Use a number from 1 to 50.').default(20),
});

module.exports = { supervisionQuery, reportQuery, notificationListQuery };
