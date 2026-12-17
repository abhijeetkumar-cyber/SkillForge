// zod describes the shape of data and checks it.
import { z } from 'zod';
// The role values, so the role field accepts only the four roles.
import { ROLES } from '@/constants/roles';

/*
 * The "Invite user" form of the admin. The page validates with this schema (zodResolver), and
 * the API checks the same rules again (backend/src/validators/invite.validators.js), because a
 * server must not trust the browser.
 */

// An optional id from a <select>: the empty option ('') becomes null.
// preprocess() runs before the check, so '' and undefined both arrive as null.
const optionalId = z.preprocess((value) => (value === '' || value === undefined ? null : value), z.string().nullable());

// The fields of the invite, without the cross-field rule below (adminSchemas reuses them for a direct account).
export const inviteFields = z.object({
  // The full name the new account gets. The accept page greets the person with it.
  name: z.string().trim().min(2, 'Enter the full name.').max(80, 'Use 80 characters or fewer.'),
  // The work email: trimmed, lower case, valid format. pipe() checks the format only when not empty.
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Enter the email address.')
    .pipe(z.email('Enter a valid email address, like name@example.com.')),
  // One of the four role values. z.enum() lists the allowed strings.
  role: z.enum(Object.values(ROLES), { error: 'Choose a role.' }),
  // The department id. The service checks that it exists.
  departmentId: z.string().min(1, 'Choose a department.'),
  // The job title shown on the profile.
  jobTitle: z.string().trim().min(2, 'Enter the job title.').max(80, 'Use 80 characters or fewer.'),
  // The manager of the new person, or null.
  managerId: optionalId,
  // The trainer of a new trainee (optional; the manager can choose one later).
  trainerId: optionalId,
});

// The full schema: every trainee must have a manager.
// "when" lets the rule run as soon as role and managerId are valid, before the other fields.
export const createInviteSchema = inviteFields.refine((values) => values.role !== ROLES.EMPLOYEE || Boolean(values.managerId), {
  // The message and the field that shows it.
  error: 'Choose the trainee’s manager.',
  path: ['managerId'],
  // Run the rule when only these two fields are valid (the same trick as acceptInviteSchema).
  when: (payload) => inviteFields.pick({ role: true, managerId: true }).safeParse(payload.value).success,
});

// One person of a bulk invite: a name and an email. The other fields are shared by the whole batch.
const bulkPerson = inviteFields.pick({ name: true, email: true });

/**
 * The bulk "Invite people" form: up to 50 people with the same role, department, job title,
 * manager and trainer. The page turns each "Name, email" line into one person.
 */
export const bulkInviteSchema = inviteFields
  .omit({ name: true, email: true })
  .extend({
    people: z.array(bulkPerson, { error: 'Add at least one person.' }).min(1, 'Add at least one person.').max(50, 'Invite 50 people or fewer at a time.'),
  })
  .refine((values) => values.role !== ROLES.EMPLOYEE || Boolean(values.managerId), {
    error: 'Choose the trainees’ manager.',
    path: ['managerId'],
  });
