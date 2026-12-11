// The role names, so each row uses ROLES.EMPLOYEE and not a typed string.
import { ROLES } from '@/constants/roles';
// The localStorage "database": the table keeps new accounts and trainer changes after a refresh.
import { loadTable, saveTable } from '@/lib/mockDb';

/**
 * Mock "users" table.
 *
 * Each object has the same fields as a row of the future PostgreSQL users
 * table, except `password`. A real API stores only a password hash and never
 * sends it to the browser. Here the mock auth service compares the plain
 * value, and toPublicUser() removes it from every response.
 *
 * status:    "active" can log in, "deactivated" cannot (someone who left).
 * managerId: the user's manager, so managers can see their team (Step 11).
 *            Every trainee (role "employee") has one.
 * trainerId: the trainer of a trainee, or null. The trainer sees and assigns courses to
 *            the trainees that point to them. The manager sets it (userService.assignTrainer).
 *            Other roles always have null.
 *
 * The other fields (explained once here, the same in every row):
 * id:           a unique key. The "usr_" start shows that it is a user id.
 * name:         the full name the interface shows.
 * email:        the login name. Stored in lower case, and unique (Phase 2: @unique in Prisma).
 * password:     the demo password in plain text (mock only, see above).
 * role:         one of the four ROLES. It decides what the person may do.
 * departmentId: the id of a row in src/data/departments.js.
 * jobTitle:     the job title the profile shows.
 * avatarUrl:    a link to a profile picture, or null to show initials.
 * createdAt:    when the account was made, as an ISO 8601 date string.
 * employeeId:   the HR staff number, like "SF-1006". Unique. Added to older saved rows below.
 */

/** Password of every demo account. */
// The demo buttons on the login page fill in this password.
export const DEMO_PASSWORD = 'Password123';

// The seed rows: the table as it is the first time the app runs in a browser.
// The services push new rows when an invite is accepted, and change trainerId.
const SEED_USERS = [
  // Demo trainee: Rahul Mehta, in Vikram's team, with Asha as his trainer. He has one overdue mandatory course.
  {
    id: 'usr_employee_01',
    name: 'Rahul Mehta',
    email: 'employee@skillforge.dev',
    password: DEMO_PASSWORD,
    role: ROLES.EMPLOYEE,
    status: 'active',
    departmentId: 'dep_engineering',
    jobTitle: 'Software Engineer',
    managerId: 'usr_manager_01',
    trainerId: 'usr_trainer_01',
    avatarUrl: null,
    createdAt: '2026-03-01T08:15:00.000Z',
  },
  // Demo manager: Vikram Shah. He has no manager himself (managerId is null).
  // Rahul, Asha, Meera and Karan point to him, so they are his team.
  {
    id: 'usr_manager_01',
    name: 'Vikram Shah',
    email: 'manager@skillforge.dev',
    password: DEMO_PASSWORD,
    role: ROLES.MANAGER,
    status: 'active',
    departmentId: 'dep_engineering',
    jobTitle: 'Engineering Manager',
    managerId: null,
    trainerId: null,
    avatarUrl: null,
    createdAt: '2026-01-20T09:00:00.000Z',
  },
  // Demo trainer: Asha Verma. She teaches the software courses and the security awareness course.
  // Her trainees are Rahul and Meera (their trainerId points to her).
  {
    id: 'usr_trainer_01',
    name: 'Asha Verma',
    email: 'trainer@skillforge.dev',
    password: DEMO_PASSWORD,
    role: ROLES.TRAINER,
    status: 'active',
    departmentId: 'dep_engineering',
    jobTitle: 'Senior Full Stack Engineer',
    managerId: 'usr_manager_01',
    trainerId: null,
    avatarUrl: null,
    createdAt: '2026-02-10T10:30:00.000Z',
  },
  // Demo admin: Priya Nair, the L&D lead. She sends the invites and sees everyone.
  {
    id: 'usr_admin_01',
    name: 'Priya Nair',
    email: 'admin@skillforge.dev',
    password: DEMO_PASSWORD,
    role: ROLES.ADMIN,
    status: 'active',
    departmentId: 'dep_people',
    jobTitle: 'Learning and Development Lead',
    managerId: null,
    trainerId: null,
    avatarUrl: null,
    createdAt: '2026-01-05T09:00:00.000Z',
  },
  // Colleagues with training records, so the manager has a team and the admin
  // sees more than the four demo accounts. They can log in too (same password).
  // Meera Iyer: in Vikram's team, on track with her training. Asha is her trainer.
  {
    id: 'usr_employee_02',
    name: 'Meera Iyer',
    email: 'meera.iyer@skillforge.dev',
    password: DEMO_PASSWORD,
    role: ROLES.EMPLOYEE,
    status: 'active',
    departmentId: 'dep_engineering',
    jobTitle: 'Frontend Developer',
    managerId: 'usr_manager_01',
    trainerId: 'usr_trainer_01',
    avatarUrl: null,
    createdAt: '2026-04-14T09:00:00.000Z',
  },
  // Karan Malhotra: in Vikram's team, joined recently and behind on training.
  // He has no trainer yet, so the manager can show the "assign a trainer" step.
  {
    id: 'usr_employee_03',
    name: 'Karan Malhotra',
    email: 'karan.malhotra@skillforge.dev',
    password: DEMO_PASSWORD,
    role: ROLES.EMPLOYEE,
    status: 'active',
    departmentId: 'dep_engineering',
    jobTitle: 'QA Engineer',
    managerId: 'usr_manager_01',
    trainerId: null,
    avatarUrl: null,
    createdAt: '2026-09-01T09:00:00.000Z',
  },
  // Sneha Pillai: in Sales, in Anita's team. Rohan is her trainer.
  {
    id: 'usr_employee_04',
    name: 'Sneha Pillai',
    email: 'sneha.pillai@skillforge.dev',
    password: DEMO_PASSWORD,
    role: ROLES.EMPLOYEE,
    status: 'active',
    departmentId: 'dep_sales',
    jobTitle: 'Account Executive',
    managerId: 'usr_manager_02',
    trainerId: 'usr_trainer_02',
    avatarUrl: null,
    createdAt: '2026-05-18T09:00:00.000Z',
  },
  // Deepak Joshi: in Finance, in Anita's team. Rohan is his trainer.
  {
    id: 'usr_employee_05',
    name: 'Deepak Joshi',
    email: 'deepak.joshi@skillforge.dev',
    password: DEMO_PASSWORD,
    role: ROLES.EMPLOYEE,
    status: 'active',
    departmentId: 'dep_finance',
    jobTitle: 'Financial Analyst',
    managerId: 'usr_manager_02',
    trainerId: 'usr_trainer_02',
    avatarUrl: null,
    createdAt: '2026-02-02T09:00:00.000Z',
  },
  // A second team, so a manager or trainer can check that they do not see the other team.
  // Anita Desai: manager of Sneha and Deepak (Sales and Finance).
  {
    id: 'usr_manager_02',
    name: 'Anita Desai',
    email: 'anita.desai@skillforge.dev',
    password: DEMO_PASSWORD,
    role: ROLES.MANAGER,
    status: 'active',
    departmentId: 'dep_sales',
    jobTitle: 'Business Operations Manager',
    managerId: null,
    trainerId: null,
    avatarUrl: null,
    createdAt: '2026-01-25T09:00:00.000Z',
  },
  // Rohan Gupta: trainer of Sneha and Deepak. In Anita's team.
  {
    id: 'usr_trainer_02',
    name: 'Rohan Gupta',
    email: 'rohan.gupta@skillforge.dev',
    password: DEMO_PASSWORD,
    role: ROLES.TRAINER,
    status: 'active',
    departmentId: 'dep_sales',
    jobTitle: 'Sales and Finance Trainer',
    managerId: 'usr_manager_02',
    trainerId: null,
    avatarUrl: null,
    createdAt: '2026-02-15T09:00:00.000Z',
  },
];

// The name of the table in localStorage. The "v2" changes when the seed rows change,
// so a browser with an older copy starts again from the new seed.
const USERS_TABLE = 'users.v2';

// "export" lets the services import the array. It is the saved table, or the seed rows
// the first time. Every module gets this same array, so a change is seen everywhere.
export const users = loadTable(USERS_TABLE, SEED_USERS);

// The employee number of each demo user (HR's staff number, shown in the directories).
const SEED_EMPLOYEE_IDS = {
  usr_admin_01: 'SF-1001',
  usr_manager_01: 'SF-1002',
  usr_manager_02: 'SF-1003',
  usr_trainer_01: 'SF-1004',
  usr_trainer_02: 'SF-1005',
  usr_employee_01: 'SF-1006',
  usr_employee_02: 'SF-1007',
  usr_employee_03: 'SF-1008',
  usr_employee_04: 'SF-1009',
  usr_employee_05: 'SF-1010',
};

/** The next free employee number, like "SF-1011" (one more than the highest in the table). */
export function nextEmployeeId() {
  // The number part of every "SF-<number>" in the table, and 1000 so an empty table starts at SF-1001.
  const numbers = users.map((person) => Number(String(person.employeeId ?? '').replace('SF-', '')) || 0);
  return `SF-${Math.max(1000, ...numbers) + 1}`;
}

// Older saved tables have no employee numbers: give each row its demo number, or the next free one.
// ??= sets the value only when it is missing, so a saved number never changes.
let migrated = false;
for (const person of users) {
  if (!person.employeeId) {
    person.employeeId = SEED_EMPLOYEE_IDS[person.id] ?? nextEmployeeId();
    migrated = true;
  }
}

/** Save the table after a service changed it (Phase 2: the database saves each change). */
export function saveUsers() {
  saveTable(USERS_TABLE, users);
}

// Save the migrated rows once, so the numbers stay the same after a refresh.
if (migrated) saveUsers();
