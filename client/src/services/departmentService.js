// The mock "departments" table.
import { departments } from '@/data/departments';
// wait(ms) returns a Promise that resolves after ms milliseconds (fake network time).
import { wait } from '@/lib/wait';
// Checks the session, like the auth middleware of the future API.
import { requireRequestUser } from '@/services/mockSession';

// How long this fake request takes, in milliseconds.
const LATENCY_MS = 300;

/**
 * GET /api/departments
 * 200:     [{ id, name }]
 * 401:     UNAUTHENTICATED
 *
 * In Phase 2 the Express route runs prisma.department.findMany() and sends the rows.
 */
export async function listDepartments() {
  // Pretend the request travels over the network.
  await wait(LATENCY_MS);
  // Only logged-in users get the list. This throws a 401 ApiError when the session is not valid.
  requireRequestUser();
  // Send a copy of each row with only the id and the name.
  // A copy means the page cannot change the mock table by accident.
  return departments.map(({ id, name }) => ({ id, name }));
}
