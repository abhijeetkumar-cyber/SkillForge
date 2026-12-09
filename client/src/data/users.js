// The role names, so each row uses ROLES.EMPLOYEE and not a typed string.
import { ROLES } from '@/constants/roles';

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
 */

/** Password of every demo account. */
// The demo buttons on the login page fill in this password.
export const DEMO_PASSWORD = 'Password123';

// "export" lets the services import the array. Each object is one row.
// The services also push new rows into it when an invite is accepted.
export const users = [
  // Demo employee: Rahul Mehta, in Vikram's team. He has one overdue mandatory course.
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
    avatarUrl: null,
    createdAt: '2026-01-20T09:00:00.000Z',
  },
  // Demo trainer: Asha Verma. She teaches the software courses and the security awareness course.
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
    avatarUrl: null,
    createdAt: '2026-01-05T09:00:00.000Z',
  },
  // Colleagues with training records, so the manager has a team and the admin
  // sees more than the four demo accounts. They can log in too (same password).
  // Meera Iyer: in Vikram's team, on track with her training.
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
    avatarUrl: null,
    createdAt: '2026-04-14T09:00:00.000Z',
  },
  // Karan Malhotra: in Vikram's team, joined recently and behind on training.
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
    avatarUrl: null,
    createdAt: '2026-09-01T09:00:00.000Z',
  },
  // Sneha Pillai: in Sales, with no manager in the demo, so only the admin sees her training.
  {
    id: 'usr_employee_04',
    name: 'Sneha Pillai',
    email: 'sneha.pillai@skillforge.dev',
    password: DEMO_PASSWORD,
    role: ROLES.EMPLOYEE,
    status: 'active',
    departmentId: 'dep_sales',
    jobTitle: 'Account Executive',
    managerId: null,
    avatarUrl: null,
    createdAt: '2026-05-18T09:00:00.000Z',
  },
  // Deepak Joshi: in Finance, with no manager in the demo, so only the admin sees his training.
  {
    id: 'usr_employee_05',
    name: 'Deepak Joshi',
    email: 'deepak.joshi@skillforge.dev',
    password: DEMO_PASSWORD,
    role: ROLES.EMPLOYEE,
    status: 'active',
    departmentId: 'dep_finance',
    jobTitle: 'Financial Analyst',
    managerId: null,
    avatarUrl: null,
    createdAt: '2026-02-02T09:00:00.000Z',
  },
];
