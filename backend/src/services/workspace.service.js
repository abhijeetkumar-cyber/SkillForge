/**
 * Workspace pages that need course assignments (Phase 6): the mock's
 * client/src/services/workspaceService.js listCatalogue() and getTraineeWorkspaceInfo().
 *
 *   GET /workspace/catalogue?search=&categoryId=   listCatalogue           staff
 *   GET /workspace/trainees/:userId                getTraineeWorkspaceInfo staff who can see the person
 *
 *   GET /workspace/overview                        getWorkspaceOverview    staff (Phase 8: one shape per role)
 *
 * The overview needs the supervision rows (falling behind), so it came with Phase 8.
 */

const mongoose = require('mongoose');
const { Course, Enrollment, User, Group, TrainerAssignment, Submission, Invitation } = require('../models');
const { ROLES, COURSE_STATUS, COURSE_CATEGORY_LABELS, ENROLLMENT_SOURCE_LABELS, USER_STATUS, GROUP_STATUS, INVITE_STATUS, REVIEW_STATUS, LEARNER_STATUS, OVERVIEW_DEADLINE_DAYS } = require('../models/enums');
const { ApiError } = require('../utils/ApiError');
const { isTrainee, canAssignCourse, canAssignTrainer, findVisibleUser, peopleScopeFilter } = require('./access.service');
const { trusted } = require('./enrollmentView');
const { pathStateOf } = require('./learningPath.service');
const { idOf, iso, nameRef } = require('./presenters');

const categoryLabelOf = (categoryId) => COURSE_CATEGORY_LABELS[categoryId] ?? categoryId;

/** The admin, or the trainer of the course, may edit it (the mock's canManageCourse). */
const canManageCourse = (viewer, course) => viewer.role === ROLES.ADMIN || (viewer.role === ROLES.TRAINER && String(course.trainerId) === String(viewer._id));

/**
 * GET /workspace/catalogue?search=&categoryId=
 * The published courses, with how many trainees in the viewer's scope have each one.
 * 200: { items: [{ id, title, description, categoryId, categoryLabel, level, durationMinutes, lessonCount, trainer,
 *        assignedCount, completedCount, permissions: { canAssign, canEdit } }], total, categories: [{ id, label }] }
 */
async function listCatalogue(viewer, { search = '', categoryId = '' } = {}) {
  const scopeFilter = peopleScopeFilter(viewer);
  const people = scopeFilter ? await User.find(scopeFilter).select('role status managerId trainerId') : [];
  const scope = new Set(people.filter(isTrainee).map((person) => String(person._id)));
  const canAssignAny = people.some((person) => canAssignCourse(viewer, person));

  const published = await Course.find({ status: COURSE_STATUS.PUBLISHED }).collation({ locale: 'en' }).sort({ title: 1 }).lean();
  const words = String(search).trim().toLowerCase();
  const shown = published
    .filter((course) => !categoryId || course.categoryId === categoryId)
    .filter((course) => !words || `${course.title} ${course.description ?? ''}`.toLowerCase().includes(words));
  const [rows, trainers] = await Promise.all([
    Enrollment.find({ courseId: trusted(shown.map((course) => course._id)) }).select('userId courseId completedAt').lean(),
    User.find({ _id: trusted(shown.map((course) => course.trainerId)) }).select('name').lean(),
  ]);
  const trainerOf = new Map(trainers.map((person) => [String(person._id), nameRef(person)]));
  const items = shown.map((course) => {
    const mine = rows.filter((row) => String(row.courseId) === String(course._id) && scope.has(String(row.userId)));
    return {
      id: idOf(course),
      title: course.title,
      description: course.description ?? '',
      categoryId: course.categoryId,
      categoryLabel: categoryLabelOf(course.categoryId),
      level: course.level ?? null,
      durationMinutes: course.durationMinutes,
      lessonCount: course.lessonCount,
      trainer: trainerOf.get(String(course.trainerId)) ?? null,
      assignedCount: mine.length,
      completedCount: mine.filter((row) => row.completedAt).length,
      permissions: { canAssign: canAssignAny, canEdit: canManageCourse(viewer, course) },
    };
  });
  const categories = [...new Map(published.map((course) => [course.categoryId, { id: course.categoryId, label: categoryLabelOf(course.categoryId) }])).values()].sort((a, b) =>
    a.label.localeCompare(b.label),
  );
  return { items, total: items.length, categories };
}

/**
 * GET /workspace/trainees/:userId
 * The parts of a trainee profile that the workspace adds to the profile.
 * 200: { person: { id, role, status, trainerInstruction, trainerAssignedAt, trainerAssignedBy },
 *        groups: [{ id, name, status }],
 *        path: the path state (items top to bottom, current, completedCount, total), or null for staff,
 *        courses: [{ ...enrollment, sourceLabel, groupName, pathState, position }] (in path order),
 *        permissions: { canAssignTrainer, canAssignCourse, canEditPath, canChangeResources } }
 * 404 USER_NOT_FOUND
 */
async function getTraineeWorkspaceInfo(viewer, userId) {
  const person = await findVisibleUser(viewer, userId);
  const path = isTrainee(person) ? await pathStateOf(person) : null;
  const courses = (path?.items ?? []).map((item) => ({
    ...item.enrollment,
    position: item.position,
    pathState: item.state,
    groupName: item.groupName,
    sourceLabel: item.groupName ? `Group: ${item.groupName}` : (ENROLLMENT_SOURCE_LABELS[item.enrollment.source] ?? item.enrollment.source),
  }));
  const [current, groups] = await Promise.all([
    TrainerAssignment.findOne({ traineeId: person._id, isCurrent: true }).populate({ path: 'assignedById', select: 'name' }).lean(),
    Group.find({ memberIds: person._id }).collation({ locale: 'en' }).sort({ name: 1 }).select('name status').lean(),
  ]);
  const canChange = canAssignCourse(viewer, person);
  return {
    person: {
      id: idOf(person),
      role: person.role,
      status: person.status,
      trainerInstruction: current?.instruction ?? '',
      trainerAssignedAt: iso(current?.assignedAt),
      trainerAssignedBy: nameRef(current?.assignedById),
    },
    groups: groups.map((group) => ({ id: idOf(group), name: group.name, status: group.status })),
    path,
    courses,
    permissions: { canAssignTrainer: canAssignTrainer(viewer, person), canAssignCourse: canChange, canEditPath: canChange, canChangeResources: canChange },
  };
}

/** The trainee rows that need attention: falling behind first, then work waiting for review (8 at most). */
function needsAttention(rows) {
  return rows
    .filter((row) => row.status === LEARNER_STATUS.FALLING_BEHIND || row.pendingReviews > 0)
    .sort((a, b) => Number(b.status === LEARNER_STATUS.FALLING_BEHIND) - Number(a.status === LEARNER_STATUS.FALLING_BEHIND) || a.name.localeCompare(b.name))
    .slice(0, 8)
    .map(supervision().publicRow);
}

// Required when first used: supervision.service.js requires learningPath.service.js, as this file does.
const supervision = () => require('./supervision.service');

/**
 * GET /workspace/overview
 * 200: { role, counts, needsAttention: [trainee row], recentSubmissions: [...], deadlines: [...] }
 *   admin:   counts { users, trainees, trainers, managers, courses, publishedCourses, activePaths, pendingInvites, completionPercent, overdue, pendingReviews, deactivated }
 *   manager: counts { trainees, trainers, activeCourses, behindSchedule, upcomingDeadlines, completedCourses, pendingAssessments }
 *   trainer: counts { trainees, groups, courses, publishedCourses, activePaths, pendingReviews }
 * 403 FORBIDDEN (trainees)
 */
async function getWorkspaceOverview(viewer) {
  if (![ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER].includes(viewer.role)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only admins, managers and trainers use the workspace.' });
  }
  const now = new Date();
  // The active trainees in this viewer's scope, as supervision rows.
  const trainees = (await supervision().supervisedTrainees(viewer)).filter((person) => person.status === USER_STATUS.ACTIVE);
  const { rows } = await supervision().buildTraineeRows(trainees, now);
  const scope = await require('./submission.service').scopeFilter(viewer);
  const [pendingReviews, recent] = await Promise.all([
    // The trainer's scope has $or: the combined filter is marked trusted again (sanitizeFilter).
    Submission.countDocuments(mongoose.trusted({ ...scope, status: REVIEW_STATUS.PENDING })),
    Submission.find(scope).sort({ submittedAt: -1 }).limit(6).lean(),
  ]);
  const [recentCourses, recentPeople] = await Promise.all([
    Course.find({ _id: trusted(recent.map((row) => row.courseId)) }).select('title').lean(),
    User.find({ _id: trusted(recent.map((row) => row.userId)) }).select('name').lean(),
  ]);
  const find = (list, id) => list.find((row) => String(row._id) === String(id));
  const recentSubmissions = recent.map((row) => {
    const course = find(recentCourses, row.courseId);
    return {
      id: idOf(row),
      trainee: nameRef(find(recentPeople, row.userId)),
      course: course ? { id: idOf(course), title: course.title } : null,
      status: row.status,
      attempt: row.attempt,
      submittedAt: iso(row.submittedAt),
    };
  });
  const deadlines = supervision()
    .deadlinesOf(rows, now, OVERVIEW_DEADLINE_DAYS)
    .slice(0, 8)
    .map(({ progressPercent, ...deadline }) => deadline);
  // A trainee with a path that still has a course to do.
  const activePaths = rows.filter((row) => row.pathTotal > 0 && row.pathCompleted < row.pathTotal).length;
  const base = { role: viewer.role, needsAttention: needsAttention(rows), recentSubmissions, deadlines };

  if (viewer.role === ROLES.ADMIN) {
    const [byRole, deactivated, courses, publishedCourses, pendingInvites] = await Promise.all([
      User.aggregate([{ $match: { status: USER_STATUS.ACTIVE } }, { $group: { _id: '$role', count: { $sum: 1 } } }]),
      User.countDocuments({ status: USER_STATUS.DEACTIVATED }),
      Course.countDocuments({}),
      Course.countDocuments({ status: COURSE_STATUS.PUBLISHED }),
      Invitation.countDocuments({ status: INVITE_STATUS.PENDING, expiresAt: mongoose.trusted({ $gt: now }) }),
    ]);
    const countRole = (role) => byRole.find((row) => row._id === role)?.count ?? 0;
    // Every course assignment of an active trainee (the admin's rows), for the completion rate and the overdue count.
    const items = rows.flatMap((row) => row.enrollments);
    const completed = items.filter((item) => item.completedAt).length;
    return {
      ...base,
      counts: {
        users: byRole.reduce((sum, row) => sum + row.count, 0),
        trainees: countRole(ROLES.EMPLOYEE),
        trainers: countRole(ROLES.TRAINER),
        managers: countRole(ROLES.MANAGER),
        courses,
        publishedCourses,
        activePaths,
        pendingInvites,
        completionPercent: items.length === 0 ? 0 : Math.round((completed / items.length) * 100),
        overdue: items.filter((item) => item.isOverdue).length,
        pendingReviews,
        deactivated,
      },
    };
  }

  if (viewer.role === ROLES.MANAGER) {
    return {
      ...base,
      counts: {
        trainees: rows.length,
        trainers: new Set(trainees.map((person) => person.trainerId).filter(Boolean).map(String)).size,
        activeCourses: rows.reduce((sum, row) => sum + row.activeCourses, 0),
        behindSchedule: rows.filter((row) => row.status === LEARNER_STATUS.FALLING_BEHIND).length,
        upcomingDeadlines: deadlines.filter((deadline) => !deadline.isOverdue).length,
        completedCourses: rows.reduce((sum, row) => sum + row.completedCourses, 0),
        pendingAssessments: pendingReviews,
      },
    };
  }

  // A trainer.
  const [groups, courses, publishedCourses] = await Promise.all([
    Group.countDocuments({ ownerId: viewer._id, status: GROUP_STATUS.ACTIVE }),
    Course.countDocuments({ trainerId: viewer._id }),
    Course.countDocuments({ trainerId: viewer._id, status: COURSE_STATUS.PUBLISHED }),
  ]);
  return { ...base, counts: { trainees: rows.length, groups, courses, publishedCourses, activePaths, pendingReviews } };
}

module.exports = { listCatalogue, getTraineeWorkspaceInfo, getWorkspaceOverview };
