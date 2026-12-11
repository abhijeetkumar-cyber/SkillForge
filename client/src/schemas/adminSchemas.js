// zod describes the shape of data and checks it.
import { z } from 'zod';
// The role values.
import { ROLES } from '@/constants/roles';

/*
 * The admin forms: edit a user, and add or rename a department. The pages validate with these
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
