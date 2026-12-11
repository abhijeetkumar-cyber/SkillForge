// The role names, to compare roles without typing strings by hand.
import { ROLES } from '@/constants/roles';
// The mock "users" table.
import { users } from '@/data/users';
// The error class that every service throws.
import { ApiError } from '@/services/apiError';

/*
 * Who may see and change whom. Every service calls these rules after requireRequestUser(),
 * so the rules hold even when someone calls a service without the page (Phase 2: an
 * Express middleware or a policy module runs the same checks for each request).
 *
 *   Admin    sees every user. Invites users. Assigns trainers and courses to any active trainee.
 *   Manager  sees their team (managerId = the manager). Assigns a trainer and courses to
 *            the trainees of the team.
 *   Trainer  sees their trainees (trainerId = the trainer). Assigns courses to them.
 *   Trainee  (role "employee") sees only their own profile.
 *
 * Courses: a trainer manages (builds, publishes, archives) their own courses; an admin every course.
 */

/** true when the person is a trainee (the stored role value is "employee"). */
export function isTrainee(person) {
  // The label says "Trainee"; the value stays 'employee' so saved data keeps working.
  return person.role === ROLES.EMPLOYEE;
}

/** true when the person reports to the viewer (the viewer is their manager). */
function isInTeamOf(viewer, person) {
  // Only a manager has a team, and the team is the people whose managerId is the manager.
  return viewer.role === ROLES.MANAGER && person.managerId === viewer.id;
}

/** true when the viewer is the trainer of this trainee. */
function isTraineeOf(viewer, person) {
  // Only a trainer has trainees: the trainees whose trainerId is the trainer.
  return viewer.role === ROLES.TRAINER && isTrainee(person) && person.trainerId === viewer.id;
}

/** You see your own profile; an admin sees everyone; a manager their team; a trainer their trainees. */
export function canViewProfile(viewer, person) {
  // true when any one of the four rules matches.
  return viewer.id === person.id || viewer.role === ROLES.ADMIN || isInTeamOf(viewer, person) || isTraineeOf(viewer, person);
}

/**
 * The people a viewer may list, or null when the role may not list anyone (trainees).
 * Admin: every user of every role. Manager: their team. Trainer: their trainees.
 */
export function peopleVisibleTo(viewer) {
  // An admin gets every other user, of every role and status.
  if (viewer.role === ROLES.ADMIN) return users.filter((person) => person.id !== viewer.id);
  // A manager gets the people who report to them (trainees, and a trainer in the team).
  if (viewer.role === ROLES.MANAGER) return users.filter((person) => isInTeamOf(viewer, person));
  // A trainer gets the trainees who point to them.
  if (viewer.role === ROLES.TRAINER) return users.filter((person) => isTraineeOf(viewer, person));
  // Trainees may not list people. null tells the caller "not allowed".
  return null;
}

/** The manager of a trainee, or an admin (any active trainee), may set the trainee's trainer. */
export function canAssignTrainer(viewer, person) {
  // An admin: any active trainee.
  if (viewer.role === ROLES.ADMIN) return isTrainee(person) && person.status === 'active';
  // A manager: a trainee in their own team. A trainer gets false.
  return isTrainee(person) && isInTeamOf(viewer, person);
}

/** The admin, or the manager or the trainer of a trainee, may assign the trainee courses and edit the trainee's learning path. */
export function canAssignCourse(viewer, person) {
  // An admin may assign to every trainee (platform-wide control).
  if (viewer.role === ROLES.ADMIN) return isTrainee(person) && person.status === 'active';
  // A trainee whose manager or trainer is the viewer.
  return isTrainee(person) && (isInTeamOf(viewer, person) || isTraineeOf(viewer, person));
}

/** true when the user may change this course: an admin, or the trainer who owns it. */
export function canManageCourse(viewer, course) {
  return viewer.role === ROLES.ADMIN || (viewer.role === ROLES.TRAINER && course.trainerId === viewer.id);
}

/** 403 when the viewer's role is not in the list. The role cannot do this action at all. */
export function requireRole(viewer, roles, message = 'You do not have permission to do this.') {
  // 403 Forbidden: logged in, but this role may not do it.
  if (!roles.includes(viewer.role)) throw new ApiError({ status: 403, code: 'FORBIDDEN', message });
}

/**
 * The user with this id when the viewer may see them, else a 404 error. The same 404 for
 * "does not exist" and "not yours to see", so the answer does not reveal who works here.
 */
export function findVisibleUser(viewer, userId) {
  // Find the user row with this id.
  const person = users.find((candidate) => candidate.id === userId);
  // No such user, or one the viewer may not see: 404 Not Found.
  if (!person || !canViewProfile(viewer, person)) {
    throw new ApiError({ status: 404, code: 'USER_NOT_FOUND', message: 'This profile does not exist, or you cannot see it.' });
  }
  // The full row, for the service that called this function.
  return person;
}
