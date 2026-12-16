/**
 * Groups of trainees (Phase 3): the mock's client/src/services/groupService.js.
 *
 *   GET   /groups?status=&search=      listGroups
 *   GET   /groups/:id                  getGroup
 *   POST  /groups                      createGroup
 *   PATCH /groups/:id                  updateGroup
 *   POST  /groups/:id/archive          archive (the members keep their courses)
 *   POST  /groups/:id/restore          restore
 *   POST  /groups/:id/assignments      assign courses (enrollment.service.js, Phase 6)
 *
 * Trainers and managers make groups of the trainees they manage; admins see and
 * change every group. Somebody else's group answers 404 GROUP_NOT_FOUND, the same
 * as a group that does not exist.
 *
 * Course numbers (courseCount, a member's progress) come from the enrollments
 * that the group's assignments made (Enrollment.groupId), for the current members.
 */

const mongoose = require('mongoose');
const { Group, User, Enrollment } = require('../models');
const { ROLES, GROUP_STATUS, USER_STATUS } = require('../models/enums');
const { ApiError } = require('../utils/ApiError');
const { isTrainee, canAssignCourse, canViewProfile, isInTeamOf, isTraineeOf } = require('./access.service');
const { recordAudit } = require('./audit.service');
const { idOf, iso, nameRef } = require('./presenters');
const { enrollmentLookups, toPublicEnrollment, trusted } = require('./enrollmentView');
const { escapeRegex } = require('./user.service');

const groupNotFound = () => new ApiError({ status: 404, code: 'GROUP_NOT_FOUND', message: 'This group does not exist, or it is not yours.' });
const groupExists = () => new ApiError({ status: 409, code: 'GROUP_EXISTS', message: 'You already have a group with this name.', field: 'name' });
const badMembers = () => new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'A group can only have trainees that you manage.', field: 'memberIds' });

/** The group the viewer may see and change: their own, or any for an admin. 404 otherwise. */
async function requireGroup(viewer, groupId) {
  const group = mongoose.isValidObjectId(groupId) ? await Group.findById(groupId) : null;
  if (!group || (viewer.role !== ROLES.ADMIN && String(group.ownerId) !== String(viewer._id))) throw groupNotFound();
  return group;
}

/** The member ids without repeats, or 422 unless every one is a trainee the viewer manages. */
async function requireMembers(viewer, memberIds) {
  const unique = [...new Set(memberIds)];
  if (unique.some((id) => !mongoose.isValidObjectId(id))) throw badMembers();
  const people = await User.find({ _id: mongoose.trusted({ $in: unique }) }).select('role status managerId trainerId');
  if (people.length !== unique.length) throw badMembers();
  // A member must be a trainee the viewer may assign courses to. A member who was deactivated
  // later may stay in the group (the owner still manages them), but cannot be assigned courses.
  const managesInactive = (person) =>
    person.status !== USER_STATUS.ACTIVE && (viewer.role === ROLES.ADMIN || isInTeamOf(viewer, person) || isTraineeOf(viewer, person));
  if (people.some((person) => !isTrainee(person) || !(canAssignCourse(viewer, person) || managesInactive(person)))) throw badMembers();
  return unique;
}

/** 409 when another group of the same owner has this name (case ignored). The unique index backs this up. */
async function requireFreeName(ownerId, name, exceptId = null) {
  const filter = { ownerId, name };
  if (exceptId) filter._id = mongoose.trusted({ $ne: exceptId });
  if (await Group.exists(filter).collation({ locale: 'en', strength: 2 })) throw groupExists();
}

/** Saves a group; two saves of the same name at the same moment: the index refuses the second. */
async function saveGroup(group) {
  try {
    await group.save();
  } catch (error) {
    if (error.code === 11000) throw groupExists();
    throw error;
  }
}

/** A group in a list (the mock's toListItem()). Expects ownerId populated with { name }. */
function toListItem(group, courseCount = 0) {
  return {
    id: idOf(group),
    name: group.name,
    description: group.description,
    status: group.status,
    owner: nameRef(group.ownerId),
    memberCount: group.memberIds.length,
    // The different courses this group assigned to its current members.
    courseCount,
    createdAt: iso(group.createdAt),
    updatedAt: iso(group.updatedAt),
  };
}

/** The enrollments that these groups' assignments made for their CURRENT members. */
async function groupEnrollments(groups) {
  const rows = await Enrollment.find({ groupId: trusted(groups.map((group) => group._id)) }).lean();
  const membersOf = new Map(groups.map((group) => [String(group._id), new Set(group.memberIds.map(String))]));
  return rows.filter((row) => membersOf.get(String(row.groupId))?.has(String(row.userId)));
}

/** { groupId: number of different courses the group assigned } (the mock's courseCount). */
async function courseCounts(groups) {
  const courses = new Map(groups.map((group) => [String(group._id), new Set()]));
  for (const row of await groupEnrollments(groups)) courses.get(String(row.groupId)).add(String(row.courseId));
  return new Map([...courses].map(([id, set]) => [id, set.size]));
}

const presentGroup = async (group) => {
  const fresh = await Group.findById(group._id).populate({ path: 'ownerId', select: 'name' });
  return toListItem(fresh, (await courseCounts([fresh])).get(String(fresh._id)));
};

// ---------- Endpoints ----------

/** GET /groups?status=active|archived&search= → { items } (status '' = both). */
async function listGroups(viewer, { status = GROUP_STATUS.ACTIVE, search = '' } = {}) {
  const filter = {};
  if (viewer.role !== ROLES.ADMIN) filter.ownerId = viewer._id;
  if (status) filter.status = status;
  if (search.trim()) filter.name = new RegExp(escapeRegex(search.trim()), 'i');
  const groups = await Group.find(filter).populate({ path: 'ownerId', select: 'name' }).collation({ locale: 'en' }).sort({ name: 1 });
  const counts = await courseCounts(groups);
  return { items: groups.map((group) => toListItem(group, counts.get(String(group._id)))) };
}

/**
 * GET /groups/:id
 * 200: { group, members: [{ id, name, employeeId, jobTitle, department, accountStatus,
 *        groupCourseCount, groupCompletedCount, progressPercent }],
 *        courses: [{ id, title, assignedCount, completedCount }], permissions }
 */
async function getGroup(viewer, groupId) {
  const group = await requireGroup(viewer, groupId);
  await group.populate({ path: 'ownerId', select: 'name' });
  // Only the members the viewer may still see (security audit 2026-12-15, finding L-5): a trainee who
  // moved to another trainer or manager stays in the old owner's group, but their data is not shown.
  const people = (await User.find({ _id: mongoose.trusted({ $in: group.memberIds }) }).populate({ path: 'departmentId', select: 'name' })).filter((person) =>
    canViewProfile(viewer, person),
  );
  const visibleIds = new Set(people.map((person) => String(person._id)));
  const rows = (await groupEnrollments([group])).filter((row) => visibleIds.has(String(row.userId)));
  const lookups = await enrollmentLookups(rows);
  const now = new Date();
  const views = rows.map((row) => ({ row, view: toPublicEnrollment(row, lookups, now) })).filter(({ view }) => view);
  // In the group's order (the order people were added), like the mock.
  const members = group.memberIds
    .map((id) => people.find((person) => String(person._id) === String(id)))
    .filter(Boolean)
    .map((person) => {
      // The courses this group gave the member, and their progress.
      const mine = views.filter(({ row }) => String(row.userId) === String(person._id)).map(({ view }) => view);
      return {
        id: idOf(person),
        name: person.name,
        employeeId: person.employeeId ?? null,
        jobTitle: person.jobTitle,
        department: nameRef(person.departmentId),
        accountStatus: person.status,
        groupCourseCount: mine.length,
        groupCompletedCount: mine.filter((view) => view.status === 'completed').length,
        progressPercent: mine.length === 0 ? 0 : Math.round(mine.reduce((sum, view) => sum + view.progressPercent, 0) / mine.length),
      };
    });
  // The courses this group assigned, with how many members have and completed each.
  const byCourse = new Map();
  for (const { row, view } of views) {
    const entry = byCourse.get(view.course.id) ?? { id: view.course.id, title: view.course.title, assignedCount: 0, completedCount: 0 };
    entry.assignedCount += 1;
    if (row.completedAt) entry.completedCount += 1;
    byCourse.set(view.course.id, entry);
  }
  const courses = [...byCourse.values()].sort((a, b) => a.title.localeCompare(b.title));
  const active = group.status === GROUP_STATUS.ACTIVE;
  return {
    group: toListItem(group, courses.length),
    members,
    courses,
    permissions: { canEdit: active, canArchive: active, canRestore: !active, canAssign: active && members.length > 0 },
  };
}

/** POST /groups  Body: { name, description, memberIds } → 201 the group   409 GROUP_EXISTS   422 */
async function createGroup(viewer, values, { ctx }) {
  await requireFreeName(viewer._id, values.name);
  const memberIds = await requireMembers(viewer, values.memberIds);
  const group = new Group({ name: values.name, description: values.description, ownerId: viewer._id, memberIds });
  await saveGroup(group);
  await recordAudit({ actor: viewer, action: 'group.create', target: { type: 'group', id: group._id }, changes: { name: group.name, memberCount: memberIds.length }, ctx });
  return presentGroup(group);
}

/**
 * PATCH /groups/:id  Body: { name, description, memberIds }
 * A member who leaves keeps the courses the group gave them (their progress stays).
 * 200   404 GROUP_NOT_FOUND   409 GROUP_ARCHIVED, GROUP_EXISTS   422
 */
async function updateGroup(viewer, groupId, values, { ctx }) {
  const group = await requireGroup(viewer, groupId);
  if (group.status !== GROUP_STATUS.ACTIVE) throw new ApiError({ status: 409, code: 'GROUP_ARCHIVED', message: 'Restore the group before you change it.' });
  await requireFreeName(group.ownerId, values.name, group._id);
  // Every member is checked against the VIEWER (an admin changing a trainer's group: any active trainee).
  group.memberIds = await requireMembers(viewer, values.memberIds);
  group.name = values.name;
  group.description = values.description;
  await saveGroup(group);
  await recordAudit({ actor: viewer, action: 'group.update', target: { type: 'group', id: group._id }, changes: { name: group.name, memberCount: group.memberIds.length }, ctx });
  return presentGroup(group);
}

/** POST /groups/:id/archive and /restore → 200 the group. The members keep their courses. */
async function setGroupStatus(viewer, groupId, status, { ctx }) {
  const group = await requireGroup(viewer, groupId);
  group.status = status;
  group.archivedAt = status === GROUP_STATUS.ARCHIVED ? new Date() : null;
  await saveGroup(group);
  await recordAudit({ actor: viewer, action: status === GROUP_STATUS.ARCHIVED ? 'group.archive' : 'group.restore', target: { type: 'group', id: group._id }, ctx });
  return presentGroup(group);
}

module.exports = { listGroups, getGroup, createGroup, updateGroup, setGroupStatus, requireGroup };
