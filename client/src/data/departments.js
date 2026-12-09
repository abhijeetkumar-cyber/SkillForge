/**
 * Mock "departments" table. Users and invites point to a department by id.
 * Step 4 adds the rest of the company data (job roles, learning paths, courses).
 *
 * Each row has two fields:
 * - id: a fixed, unique key. Other tables store this value (departmentId).
 *   The "dep_" start shows at a glance what kind of id it is.
 * - name: the text the interface shows.
 * In Phase 2 this becomes a Prisma model and a PostgreSQL table with the same columns.
 */
// "export" lets the services import the array. Each object is one row.
export const departments = [
  // The demo employee, manager and trainer work here, with two more of Vikram's team.
  { id: 'dep_engineering', name: 'Engineering' },
  // HR and L&D: the demo admin (Priya Nair) works here.
  { id: 'dep_people', name: 'People and Culture' },
  // Sneha Pillai works here, and the demo invite (Neha Kapoor) joins this department.
  { id: 'dep_sales', name: 'Sales' },
  // Deepak Joshi works here. The expired demo invite (Arjun Rao) is for this department too.
  { id: 'dep_finance', name: 'Finance' },
  // No demo user works here yet, but resources and invites can still use it.
  { id: 'dep_operations', name: 'Operations' },
];
