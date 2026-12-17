/**
 * Request schemas of the user routes (Phase 3): /admin/users/*, /users/*.
 * The rules and messages of client/src/schemas/adminSchemas.js, written again
 * for the backend (ADR-011 §5: never trust the browser).
 */

const { z, email, newPassword, objectId, optionalObjectId } = require('./common');
const { ROLES, USER_STATUS } = require('../models/enums');

/** A query value that may be missing or empty (?role=): both mean "no filter". */
const optionalQuery = (schema) => z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

/** PATCH /admin/users/:id (adminSchemas updateUserSchema). Every trainee needs a manager. */
const updateUserBody = z
  .strictObject({
    name: z.string({ error: 'Enter the full name.' }).trim().min(2, 'Enter the full name.').max(80, 'Use 80 characters or fewer.'),
    jobTitle: z.string({ error: 'Enter the job title.' }).trim().min(2, 'Enter the job title.').max(80, 'Use 80 characters or fewer.'),
    employeeId: z.string({ error: 'Use the format SF-1234.' }).trim().toUpperCase().regex(/^[A-Z]{2,4}-\d{3,6}$/, 'Use the format SF-1234.'),
    role: z.enum(Object.values(ROLES), { error: 'Choose a role.' }),
    departmentId: objectId('Choose a department.'),
    managerId: optionalObjectId('Choose an active manager from the list.'),
    trainerId: optionalObjectId('Choose an active trainer from the list.'),
  })
  .refine((values) => values.role !== ROLES.EMPLOYEE || Boolean(values.managerId), { error: 'Choose the trainee’s manager.', path: ['managerId'] });

/**
 * POST /admin/users (adminSchemas createAccountSchema): an account without an invite.
 * The invite form's fields plus the password the admin gives the person. The service
 * checks the role rules (a trainee needs a manager) and the people and department named.
 */
const createAccountBody = z.strictObject({
  name: z.string({ error: 'Enter the full name.' }).trim().min(2, 'Enter the full name.').max(80, 'Use 80 characters or fewer.'),
  email: email('Enter the email address.'),
  role: z.enum(Object.values(ROLES), { error: 'Choose a role.' }),
  departmentId: objectId('Choose a department.'),
  jobTitle: z.string({ error: 'Enter the job title.' }).trim().min(2, 'Enter the job title.').max(80, 'Use 80 characters or fewer.'),
  managerId: optionalObjectId('Choose a manager from the list.'),
  trainerId: optionalObjectId('Choose a trainer from the list.'),
  password: newPassword,
});

/** POST /admin/users/:id/status */
const userStatusBody = z.strictObject({
  status: z.enum(Object.values(USER_STATUS), { error: 'Choose active or deactivated.' }),
});

/** GET /admin/users?search=&role=&departmentId=&status= */
const adminUserListQuery = z.object({
  search: z.string().max(100, 'Use 100 characters or fewer.').default(''),
  role: optionalQuery(z.enum(Object.values(ROLES), { error: 'Choose a role.' })),
  departmentId: optionalQuery(objectId('Choose a department from the list.')),
  status: optionalQuery(z.enum(Object.values(USER_STATUS), { error: 'Choose active or deactivated.' })),
});

/** GET /users?role=trainer|manager (the pickers of the forms) */
const userPickerQuery = z.object({
  role: z.enum([ROLES.TRAINER, ROLES.MANAGER], { error: 'Choose trainer or manager.' }),
});

/** PATCH /users/:userId/trainer  (userService assignTrainer: the trainer and an optional note) */
const assignTrainerBody = z.strictObject({
  trainerId: objectId('Choose a trainer from the list.'),
  instruction: z.string({ error: 'Use 500 characters or fewer.' }).trim().max(500, 'Use 500 characters or fewer.').default(''),
});

module.exports = { createAccountBody, optionalQuery, updateUserBody, userStatusBody, adminUserListQuery, userPickerQuery, assignTrainerBody };
