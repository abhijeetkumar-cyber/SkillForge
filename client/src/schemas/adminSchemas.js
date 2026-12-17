// zod describes the shape of data and checks it.
import { z } from 'zod';
// The role values.
import { ROLES } from '@/constants/roles';
// The rules of a new password, the same as accepting an invite.
import { newPasswordField } from '@/schemas/authSchemas';
// The invite form's fields: a direct account asks for the same details.
import { inviteFields } from '@/schemas/inviteSchemas';

/*
 * The admin forms: add an account, edit a user, and add or rename a department. The pages validate with these
 * schemas, and adminUserService / organisationService check them again.
 */

// An optional id from a <select>: the empty option ('') becomes null.
const optionalId = z.preprocess((value) => (value === '' || value === undefined ? null : value), z.string().nullable());

// The fields of a user, without the cross-field rule below.
const userFields = z.object({
  name: z.string().trim().min(2, 'Enter the full name.').max(80, 'Use 80 characters or fewer.'),
  jobTitle: z.string().trim().min(2, 'Enter the job title.').max(80, 'Use 80 characters or fewer.'),
  // HR's staff number, like "SF-1011". The service checks that it is unique.
  employeeId: z.string().trim().toUpperCase().regex(/^[A-Z]{2,4}-\d{3,6}$/, 'Use the format SF-1234.'),
  role: z.enum(Object.values(ROLES), { error: 'Choose a role.' }),
  departmentId: z.string().min(1, 'Choose a department.'),
  // The manager (for trainees and anyone in a team), or null.
  managerId: optionalId,
  // The trainer (trainees only), or null.
  trainerId: optionalId,
});

/** Edit user (admin). Every trainee needs a manager. */
export const updateUserSchema = userFields.refine((values) => values.role !== ROLES.EMPLOYEE || Boolean(values.managerId), {
  error: 'Choose the trainee’s manager.',
  path: ['managerId'],
  when: (payload) => userFields.pick({ role: true, managerId: true }).safeParse(payload.value).success,
});

/** Add or rename a department. */
export const departmentSchema = z.object({
  name: z.string().trim().min(2, 'Enter the department name.').max(60, 'Use 60 characters or fewer.'),
  description: z.string().trim().max(200, 'Use 200 characters or fewer.').default(''),
});

// The "Add account" form (no invite): the invite's fields, plus the password the admin gives the
// person and the same password again. The API checks the rules again (backend createAccountBody).
const accountFields = inviteFields.extend({
  // The first password of the account. The person can change it after they log in.
  password: newPasswordField,
  // The same password again, so a typing mistake does not lock the person out.
  confirmPassword: z.string().min(1, 'Type the password again.'),
});

// Two rules across fields: a trainee needs a manager, and the two passwords must match.
// "when" runs each rule as soon as its own fields are valid, before the rest of the form.
export const createAccountSchema = accountFields
  .refine((values) => values.role !== ROLES.EMPLOYEE || Boolean(values.managerId), {
    error: 'Choose the trainee’s manager.',
    path: ['managerId'],
    when: (payload) => accountFields.pick({ role: true, managerId: true }).safeParse(payload.value).success,
  })
  .refine((values) => values.password === values.confirmPassword, {
    error: 'The two passwords are not the same.',
    path: ['confirmPassword'],
    when: (payload) => accountFields.pick({ password: true, confirmPassword: true }).safeParse(payload.value).success,
  });
