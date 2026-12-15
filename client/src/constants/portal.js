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

/*
 * Workspace pages that only some staff roles may open (the same RequireRole groups as routes/router.jsx).
 * Each entry: a test of the address and the roles that may open it. The first match decides.
 */
const ROLE_PAGES = Object.freeze([
  // Admin only: user management, managers, departments and settings.
  { test: /^\/workspace\/(users|managers|departments|settings)(\/|$)/, roles: [ROLES.ADMIN] },
  // Admins and managers: the trainer list and invitations.
  { test: /^\/workspace\/(trainers|invitations)(\/|$)/, roles: [ROLES.ADMIN, ROLES.MANAGER] },
  // Trainers and admins: the course builder, a new course, and one course with its editor and preview.
  { test: /^\/workspace\/(builder(\/|$)|courses\/[^/]+)/, roles: [ROLES.TRAINER, ROLES.ADMIN] },
  // Every other workspace page: staff only.
  { test: /^\/workspace(\/|$)/, roles: [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER] },
]);

/**
 * The page to open after a login: the page the person asked for (RequireAuth's state.from) when
 * this user's role may open it, or else the role's home page. So a trainee who logs in after a
 * trainer on the same browser never lands on the trainer's last page (a "cannot see this page" panel).
 */
export function returnPathFor(user, from) {
  // Only an address inside this app: one leading slash, never "//" (another site).
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//')) return homePathOf(user);
  // The part before "?" decides; the query string stays when the page is allowed.
  const pathname = from.split('?')[0];
  // The first rule that matches this address, if any.
  const rule = ROLE_PAGES.find((entry) => entry.test.test(pathname));
  // A page for other roles: go home instead.
  if (rule && !rule.roles.includes(user?.role)) return homePathOf(user);
  // Allowed: back to the page that asked for the login.
  return from;
}
