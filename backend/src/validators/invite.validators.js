/**
 * Request schemas of /api/invites/* (client/src/schemas/inviteSchemas.js and
 * authSchemas.js acceptInviteSchema, written again for the backend: ADR-011 §5).
 */

const { z, email, newPassword, objectId, optionalObjectId } = require('./common');
const { ROLES } = require('../models/enums');

const inviteFields = {
  name: z.string({ error: 'Enter the full name.' }).trim().min(2, 'Enter the full name.').max(80, 'Use 80 characters or fewer.'),
  email: email('Enter the email address.'),
  role: z.enum(Object.values(ROLES), { error: 'Choose a role.' }),
  departmentId: objectId('Choose a department.'),
  jobTitle: z.string({ error: 'Enter the job title.' }).trim().min(2, 'Enter the job title.').max(80, 'Use 80 characters or fewer.'),
  managerId: optionalObjectId('Choose a manager from the list.'),
  trainerId: optionalObjectId('Choose a trainer from the list.'),
};

// POST /invites. "A trainee needs a manager" is checked in the service, because a
// manager who invites does not send managerId (the API uses the manager's own id).
const createInviteBody = z.strictObject(inviteFields);

// POST /invites/bulk: up to 50 people with the same role, department, job title, manager and trainer.
const bulkInviteBody = z.strictObject({
  people: z
    .array(z.strictObject({ name: inviteFields.name, email: inviteFields.email }), { error: 'Add at least one person.' })
    .min(1, 'Add at least one person.')
    .max(50, 'Invite 50 people or fewer at a time.'),
  role: inviteFields.role,
  departmentId: inviteFields.departmentId,
  jobTitle: inviteFields.jobTitle,
  managerId: inviteFields.managerId,
  trainerId: inviteFields.trainerId,
});

// POST /invites/:token/accept (acceptInviteSchema)
const acceptInviteBody = z
  .strictObject({
    password: newPassword,
    confirmPassword: z.string({ error: 'Type your password again.' }).min(1, 'Type your password again.'),
    acceptTerms: z.literal(true, { error: 'Accept the policy to activate your account.' }),
  })
  .refine((values) => values.password === values.confirmPassword, { error: 'Passwords do not match.', path: ['confirmPassword'] });

module.exports = { createInviteBody, bulkInviteBody, acceptInviteBody };
