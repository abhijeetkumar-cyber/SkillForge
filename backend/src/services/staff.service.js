/**
 * The staff lists of the workspace (Phase 3): the mock's listStaff() in
 * client/src/services/workspaceService.js.
 *
 *   GET /workspace/staff?role=trainer   admins and managers (managers: read only, active trainers)
 *   GET /workspace/staff?role=manager   admins
 *
 * The catalogue and the trainee extras came with course assignments (Phase 6,
 * services/workspace.service.js). The workspace overview needs the supervision rows
 * (falling behind), so it comes with them in Phase 8.
 */

const mongoose = require('mongoose');
const { User, Course, Group, Submission } = require('../models');
const { ROLES, USER_STATUS, COURSE_STATUS, GROUP_STATUS, REVIEW_STATUS } = require('../models/enums');
const { ApiError } = require('../utils/ApiError');
const { idOf, nameRef } = require('./presenters');

const forbidden = (message) => new ApiError({ status: 403, code: 'FORBIDDEN', message });

/** { id: count } of documents grouped by a field, for the ids given. */
async function countBy(model, field, ids, match = {}) {
  const rows = await model.aggregate([{ $match: { ...match, [field]: { $in: ids } } }, { $group: { _id: `$${field}`, count: { $sum: 1 } } }]);
  return new Map(rows.map((row) => [String(row._id), row.count]));
}

/**
 * GET /workspace/staff?role=trainer|manager
 * trainer rows: { id, name, email, jobTitle, department, status, traineeCount, myTraineeCount, courseCount, groupCount, pendingReviews }
 * manager rows: { id, name, email, jobTitle, department, status, teamSize, traineeCount }
 * 200: { items, total }   403: FORBIDDEN (trainers, trainees; managers asking for the manager list)
 */
async function listStaff(viewer, role) {
  if (role === ROLES.MANAGER && viewer.role !== ROLES.ADMIN) throw forbidden('Only an admin can see the list of managers.');
  if (![ROLES.ADMIN, ROLES.MANAGER].includes(viewer.role)) throw forbidden('Only admins and managers can see the list of trainers.');

  const filter = { role };
  // A manager sees only active trainers; an admin sees deactivated ones too.
  if (viewer.role !== ROLES.ADMIN) filter.status = USER_STATUS.ACTIVE;
  const people = await User.find(filter).populate({ path: 'departmentId', select: 'name' }).collation({ locale: 'en' }).sort({ name: 1 });
  const ids = people.map((person) => person._id);
  const base = (person) => ({ id: idOf(person), name: person.name, email: person.email, jobTitle: person.jobTitle, department: nameRef(person.departmentId), status: person.status });
  const active = { status: USER_STATUS.ACTIVE };

  if (role === ROLES.MANAGER) {
    const [teamSizes, trainees] = await Promise.all([countBy(User, 'managerId', ids, active), countBy(User, 'managerId', ids, { ...active, role: ROLES.EMPLOYEE })]);
    const items = people.map((person) => ({ ...base(person), teamSize: teamSizes.get(idOf(person)) ?? 0, traineeCount: trainees.get(idOf(person)) ?? 0 }));
    return { items, total: items.length };
  }

  // Trainers. "My trainees" = the trainer's trainees inside the viewer's scope (a manager: their team; an admin: everyone).
  const myScope = viewer.role === ROLES.MANAGER ? { managerId: new mongoose.Types.ObjectId(String(viewer._id)) } : {};
  const [trainees, mine, courses, groups, pending] = await Promise.all([
    countBy(User, 'trainerId', ids, active),
    countBy(User, 'trainerId', ids, { ...active, ...myScope }),
    countBy(Course, 'trainerId', ids, { status: COURSE_STATUS.PUBLISHED }),
    countBy(Group, 'ownerId', ids, { status: GROUP_STATUS.ACTIVE }),
    pendingReviewsOf(ids),
  ]);
  const items = people.map((person) => {
    const id = idOf(person);
    return {
      ...base(person),
      traineeCount: trainees.get(id) ?? 0,
      myTraineeCount: mine.get(id) ?? 0,
      courseCount: courses.get(id) ?? 0,
      groupCount: groups.get(id) ?? 0,
      // Hand-ins waiting for review in this trainer's courses or from this trainer's trainees.
      pendingReviews: pending.get(id) ?? 0,
    };
  });
  return { items, total: items.length };
}

/** { trainerId: pending hand-ins in their courses or from their active trainees } (the mock's rule). */
async function pendingReviewsOf(trainerIds) {
  const [courses, trainees, pending] = await Promise.all([
    Course.find({ trainerId: mongoose.trusted({ $in: trainerIds }) }).select('trainerId').lean(),
    User.find({ trainerId: mongoose.trusted({ $in: trainerIds }), status: USER_STATUS.ACTIVE }).select('trainerId').lean(),
    Submission.find({ status: REVIEW_STATUS.PENDING }).select('courseId userId').lean(),
  ]);
  return new Map(
    trainerIds.map((trainerId) => {
      const mine = new Set(courses.filter((row) => String(row.trainerId) === String(trainerId)).map((row) => String(row._id)));
      const people = new Set(trainees.filter((row) => String(row.trainerId) === String(trainerId)).map((row) => String(row._id)));
      return [String(trainerId), pending.filter((row) => mine.has(String(row.courseId)) || people.has(String(row.userId))).length];
    }),
  );
}

module.exports = { listStaff };
