// The role values, as the keys of the maps below.
import { ROLES } from '@/constants/roles';

/**
 * Where each role works in the app. The login form, the logo and the 404 page send each person
 * to their own home page; the profile page links back to the role's people list.
 */

/** The home page of each role after login. */
export const ROLE_HOME = Object.freeze({
  // A trainee starts on their training dashboard.
  [ROLES.EMPLOYEE]: '/dashboard',
  // Managers, trainers and admins start on the overview of the management workspace.
  [ROLES.MANAGER]: '/workspace',
  [ROLES.TRAINER]: '/workspace',
  [ROLES.ADMIN]: '/workspace',
});

/** The people list of each role that has one: its address and its name. Trainees have none. */
export const PEOPLE_LIST = Object.freeze({
  [ROLES.MANAGER]: { path: '/workspace/trainees', label: 'My trainees' },
  [ROLES.TRAINER]: { path: '/workspace/trainees', label: 'My trainees' },
  [ROLES.ADMIN]: { path: '/workspace/users', label: 'User management' },
});

/** The home page of a user, or the dashboard when the role is unknown. */
export function homePathOf(user) {
  // "?." and "??" cover a missing user or an unknown role.
  return ROLE_HOME[user?.role] ?? '/dashboard';
}

/**
 * The addresses of the plain staff workspace (no 3D world, no animation). The world provider reads
 * them on the first load, so a staff page never starts the 3D scene.
 */
export const STAFF_PATH_PREFIXES = Object.freeze(['/workspace', '/trainer', '/trainees', '/admin', '/team']);

/** true when the address is a page of the staff workspace. */
export function isStaffPath(pathname) {
  return STAFF_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
