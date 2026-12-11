// The role names, so each invite uses ROLES.EMPLOYEE and not a typed string.
import { ROLES } from '@/constants/roles';
// The localStorage "database": new invites and used invites stay after a refresh,
// so an invite link copied by the admin still works when it opens in a new tab.
import { loadTable, saveTable } from '@/lib/mockDb';

/**
 * Mock "invites" table. SkillForge has no public sign-up: an admin invites
 * each employee, and the invite email holds a link to /invite/<token>.
 *
 * A real token is long and random (crypto.randomBytes). These are readable
 * so you can type the demo links by hand.
 *
 * status: "pending" until the person sets a password, then "accepted".
 *         "Expired" is not stored: inviteService works it out from expiresAt.
 *         An admin can revoke (delete) an invite that was not used.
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

// The seed rows: the table as it is the first time the app runs in a browser.
const SEED_INVITES = [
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
    // Every trainee has a manager: Anita leads Sales.
    managerId: 'usr_manager_02',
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
    managerId: 'usr_manager_02',
    invitedById: 'usr_admin_01',
    status: 'pending',
    expiresAt: '2026-06-30T23:59:59.000Z',
    acceptedAt: null,
    createdAt: '2026-06-23T10:00:00.000Z',
  },
];

// The name of the table in localStorage ("v2" changes when the seed rows change).
const INVITES_TABLE = 'invites.v2';

// "export" lets the services import the array: the saved table, or the seed rows the first time.
export const invites = loadTable(INVITES_TABLE, SEED_INVITES);

/** Save the table after a service changed it. */
export function saveInvites() {
  saveTable(INVITES_TABLE, invites);
}
