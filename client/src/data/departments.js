// The localStorage "database": departments an admin adds or renames stay after a refresh.
import { loadTable, saveTable } from '@/lib/mockDb';

/**
 * Mock "departments" table. Users and invites point to a department by id.
 *
 * Each row has these fields:
 * - id: a fixed, unique key. Other tables store this value (departmentId).
 *   The "dep_" start shows at a glance what kind of id it is.
 * - name: the text the interface shows. Unique (case is ignored).
 * - description: a short line about the department, or "".
 * - createdAt: when the row was made.
 * In Phase 2 this becomes a Prisma model and a PostgreSQL table with the same columns.
 * The admin manages the rows (organisationService).
 */
const SEED_DEPARTMENTS = [
  // The demo employee, manager and trainer work here, with two more of Vikram's team.
  { id: 'dep_engineering', name: 'Engineering', description: 'Product engineering and platform teams.' },
  // HR and L&D: the demo admin (Priya Nair) works here.
  { id: 'dep_people', name: 'People and Culture', description: 'HR, learning and development.' },
  // Sneha Pillai works here, and the demo invite (Neha Kapoor) joins this department.
  { id: 'dep_sales', name: 'Sales', description: 'Sales and customer success.' },
  // Deepak Joshi works here. The expired demo invite (Arjun Rao) is for this department too.
  { id: 'dep_finance', name: 'Finance', description: 'Finance, accounts and reporting.' },
  // No demo user works here yet, but resources and invites can still use it.
  { id: 'dep_operations', name: 'Operations', description: 'Facilities and business operations.' },
].map((row) => ({ ...row, createdAt: '2026-01-01T09:00:00.000Z' }));

// The table name in localStorage.
const DEPARTMENTS_TABLE = 'departments.v2';

// "export" lets the services import the array: the saved table, or the seed rows the first time.
export const departments = loadTable(DEPARTMENTS_TABLE, SEED_DEPARTMENTS);

/** Save the table after a change. */
export function saveDepartments() {
  saveTable(DEPARTMENTS_TABLE, departments);
}
