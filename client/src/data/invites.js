// The role names, so each invite uses ROLES.EMPLOYEE and not a typed string.
import { ROLES } from '@/constants/roles';

/**
 * Mock "invites" table. SkillForge has no public sign-up: an admin invites
 * each employee, and the invite email holds a link to /invite/<token>.
 *
 * A real token is long and random (crypto.randomBytes). These are readable
 * so you can type the demo links by hand.
 *
 * status: "pending" until the person sets a password, then "accepted".
 *
 * The other fields (explained once here, the same in every row):
 * id:           a unique key. The "inv_" start shows that it is an invite id.
 * token:        the secret part of the invite link. Whoever has it can accept the invite.
 * email, name, role, departmentId, jobTitle, managerId:
 *               the details the admin chose. They are copied into the new user row.
 * invitedById:  the id of the admin who sent the invite.
 * expiresAt:    after this time the link no longer works (the API answers 410).
 * acceptedAt:   when the person set a password, or null while it is pending.
 * createdAt:    when the admin sent the invite.
 */

/** The invite that the "Try the invite link" demo button opens. */
// Exported so the demo button and this table use the same value.
export const DEMO_INVITE_TOKEN = 'welcome-neha';

// "export" lets authService import the array. Each object is one row.
export const invites = [
  {
    // A valid invite: open /invite/welcome-neha to see the accept form.
    // It expires in 2030, so the demo keeps working for years.
    // After you accept it, it is "accepted" until the page reloads.
    id: 'inv_01',
    token: DEMO_INVITE_TOKEN,
    email: 'neha.kapoor@skillforge.dev',
    name: 'Neha Kapoor',
    role: ROLES.EMPLOYEE,
    departmentId: 'dep_sales',
    jobTitle: 'Account Executive',
    managerId: null,
    invitedById: 'usr_admin_01',
    status: 'pending',
    expiresAt: '2030-12-31T23:59:59.000Z',
    acceptedAt: null,
    createdAt: '2026-12-01T10:00:00.000Z',
  },
  {
    // Expired on purpose: open /invite/expired-demo to see the error state.
    // Its expiry date is in the past, so authService throws INVITE_EXPIRED (410).
    id: 'inv_02',
    token: 'expired-demo',
    email: 'arjun.rao@skillforge.dev',
    name: 'Arjun Rao',
    role: ROLES.EMPLOYEE,
    departmentId: 'dep_finance',
    jobTitle: 'Financial Analyst',
    managerId: null,
    invitedById: 'usr_admin_01',
    status: 'pending',
    expiresAt: '2026-06-30T23:59:59.000Z',
    acceptedAt: null,
    createdAt: '2026-06-23T10:00:00.000Z',
  },
];
