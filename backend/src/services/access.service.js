/**
 * Who may see and change whom: the backend copy of the frontend's
 * client/src/services/accessRules.js (ADR-011 §5: the backend checks everything itself).
 *
 *   Admin    sees every user.
 *   Manager  sees their team: the people whose managerId is the manager.
 *   Trainer  sees their trainees: the trainees whose trainerId is the trainer.
 *   Trainee  (role "employee") sees only their own profile.
 *
 * This is the THIRD check of the plan (Section 5.4):
 *   1. authenticate()   is someone logged in?               (401)
 *   2. requireRole()    may this kind of user use the route? (403)
 *   3. these rules      is THIS record theirs to see?        (404, see findVisibleUser)
 *
 * `viewer` and `person` are User documents (or plain objects with the same fields).
 */

const mongoose = require('mongoose');
const { User } = require('../models');
const { ROLES, USER_STATUS } = require('../models/enums');
const { ApiError } = require('../utils/ApiError');

/** Two ids are the same (ObjectId, string or null). */
const sameId = (a, b) => a != null && b != null && String(a) === String(b);

/** true when the person is a trainee (the stored role value is "employee"). */
const isTrainee = (person) => person.role === ROLES.EMPLOYEE;

/** true when the person reports to the viewer (the viewer is their manager). */
const isInTeamOf = (viewer, person) => viewer.role === ROLES.MANAGER && sameId(person.managerId, viewer._id);

/** true when the viewer is the trainer of this trainee. */
const isTraineeOf = (viewer, person) => viewer.role === ROLES.TRAINER && isTrainee(person) && sameId(person.trainerId, viewer._id);

/** You see your own profile; an admin sees everyone; a manager their team; a trainer their trainees. */
function canViewProfile(viewer, person) {
  return sameId(viewer._id, person._id) || viewer.role === ROLES.ADMIN || isInTeamOf(viewer, person) || isTraineeOf(viewer, person);
}

/**
 * The people a viewer may list, as a MongoDB filter, or null when the role may
 * not list anyone (trainees). The mock's peopleVisibleTo(), done by the database.
 */
function peopleScopeFilter(viewer) {
  if (viewer.role === ROLES.ADMIN) return { _id: mongoose.trusted({ $ne: viewer._id }) };
  if (viewer.role === ROLES.MANAGER) return { managerId: viewer._id };
  if (viewer.role === ROLES.TRAINER) return { role: ROLES.EMPLOYEE, trainerId: viewer._id };
  return null;
}

/** The manager of a trainee, or an admin (any active trainee), may set the trainee's trainer. */
// Since the security audit of 2026-12-15 (finding L-4) only ACTIVE trainees can get a trainer or a
// course, whoever asks: before, managers and trainers could still assign to deactivated accounts.
const isActiveTrainee = (person) => isTrainee(person) && person.status === USER_STATUS.ACTIVE;

function canAssignTrainer(viewer, person) {
  if (viewer.role === ROLES.ADMIN) return isActiveTrainee(person);
  return isActiveTrainee(person) && isInTeamOf(viewer, person);
}

/** The admin, or the manager or the trainer of a trainee, may assign the trainee courses and change their group. */
function canAssignCourse(viewer, person) {
  if (viewer.role === ROLES.ADMIN) return isActiveTrainee(person);
  return isActiveTrainee(person) && (isInTeamOf(viewer, person) || isTraineeOf(viewer, person));
}

const userNotFound = () => new ApiError({ status: 404, code: 'USER_NOT_FOUND', message: 'This profile does not exist, or you cannot see it.' });

/**
 * The user with this id when the viewer may see them, else 404 USER_NOT_FOUND.
 * The SAME 404 for "does not exist" and "not yours to see", so changing the id
 * in the address never reveals who works here.
 */
async function findVisibleUser(viewer, userId) {
  if (!mongoose.isValidObjectId(userId)) throw userNotFound();
  const person = await User.findById(userId);
  if (!person || !canViewProfile(viewer, person)) throw userNotFound();
  return person;
}

module.exports = {
  sameId,
  isTrainee,
  isInTeamOf,
  isTraineeOf,
  canViewProfile,
  peopleScopeFilter,
  canAssignTrainer,
  canAssignCourse,
  findVisibleUser,
};
