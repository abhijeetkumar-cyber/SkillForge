/**
 * Request schemas of the organisation routes (Phase 3): departments, settings,
 * the staff lists and the audit log. Departments and settings use the rules and
 * messages of client/src/schemas/adminSchemas.js and settingsSchemas.js.
 */

const { z, objectId } = require('./common');
const { ROLES } = require('../models/enums');
const { optionalQuery } = require('./user.validators');

/** POST /admin/departments and PATCH /admin/departments/:id (adminSchemas departmentSchema) */
const departmentBody = z.strictObject({
  name: z.string({ error: 'Enter the department name.' }).trim().min(2, 'Enter the department name.').max(60, 'Use 60 characters or fewer.'),
  description: z.string().trim().max(200, 'Use 200 characters or fewer.').default(''),
});

/** A whole number of days between min and max (settingsSchemas). JSON numbers only: "7" in quotes is refused. */
const days = (min, max) =>
  z
    .number({ error: 'Enter a number.' })
    .int('Enter a whole number.')
    .min(min, `Use ${min} day${min === 1 ? '' : 's'} or more.`)
    .max(max, `Use ${max} days or fewer.`);

/** PATCH /settings (settingsSchemas settingsSchema): both values every time, like the form. */
const settingsBody = z.strictObject({
  inviteValidDays: days(1, 30),
  fallingBehindIdleDays: days(3, 60),
});

/** GET /workspace/staff?role=  Anything but "manager" means the trainer list (the mock does the same). */
const staffQuery = z.object({
  role: z.enum([ROLES.TRAINER, ROLES.MANAGER]).catch(ROLES.TRAINER),
});

/**
 * GET /admin/audit-logs. Tight patterns: these values go into a database query
 * (the action becomes the start of a regular expression), so only plain
 * letters, dots and ids pass.
 */
const auditLogQuery = z.object({
  action: optionalQuery(z.string().max(60).regex(/^[a-z][a-zA-Z.]*$/, 'Use an action name, like user or user.update.')),
  actorId: optionalQuery(objectId('Use a user id.')),
  targetType: optionalQuery(z.string().max(40).regex(/^[a-z][a-zA-Z]*$/, 'Use a target type, like user.')),
  targetId: optionalQuery(z.string().max(60).regex(/^[A-Za-z0-9_-]+$/, 'Use a target id.')),
  cursor: optionalQuery(objectId('Use the nextCursor of the page before.')),
  limit: z.coerce.number({ error: 'Use a number from 1 to 100.' }).int('Use a number from 1 to 100.').min(1, 'Use a number from 1 to 100.').max(100, 'Use a number from 1 to 100.').default(50),
});

module.exports = { departmentBody, settingsBody, staffQuery, auditLogQuery };
