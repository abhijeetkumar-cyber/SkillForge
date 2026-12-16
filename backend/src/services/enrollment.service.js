/**
 * Course assignments (Phase 6): the mock's client/src/services/enrollmentService.js and
 * groupService.assignCoursesToGroup().
 *
 *   GET  /users/:userId/assignable-courses   listAssignableCourses
 *   POST /users/:userId/enrollments          assignCourse
 *   GET  /assignable-trainees                listAssignableTrainees
 *   POST /enrollments/bulk                   assignCourseToTrainees
 *   POST /groups/:id/assignments             assignCoursesToGroup
 *   GET  /courses/:courseId/assignments      listCourseAssignments
 *   GET  /assignments                        listAssignments
 *
 * Only an admin or the trainee's manager or trainer assigns courses; nobody enrolls
 * themselves. Only published courses can be assigned, and a course is never assigned twice
 * (the unique index on userId + courseId backs this up). Each new enrollment also goes to the
 * end of the trainee's learning path, in the same transaction.
 *
 * Emails (decision): after the commit, each trainee gets ONE "new courses" email per request,
 * listing every course they got. A failed email is logged and never undoes the assignment.
 */

const mongoose = require('mongoose');
const { Enrollment, Course, User, Group, Department } = require('../models');
const { ROLES, COURSE_STATUS, USER_STATUS, GROUP_STATUS, COURSE_CATEGORY_LABELS, COURSE_LEVEL_LABELS, ENROLLMENT_SOURCE_LABELS, NOTIFICATION_TYPES } = require('../models/enums');
const { env } = require('../config/env');
const { ApiError } = require('../utils/ApiError');
const { startOfDay, endOfDay } = require('../utils/dates');
const { isTrainee, canAssignCourse, canViewProfile, findVisibleUser, peopleScopeFilter } = require('./access.service');
const { enrollmentLookups, toPublicEnrollment, summaryOf, personRef, trusted } = require('./enrollmentView');
const { sourceOf, entryForEnrollment, addPathEntries, mayEmail } = require('./learningPath.service');
const { requireGroup } = require('./group.service');
const { recordAudit } = require('./audit.service');
const { notifyLater } = require('./notification.service');
const { idOf, nameRef } = require('./presenters');

const TZ = () => env.APP_TIMEZONE;
const unknownTrainee = (id) => ({ id: String(id), name: 'Unknown trainee' });

// ---------------------------------------------------------------------------
// Shared rules
// ---------------------------------------------------------------------------

/**
 * The trainee the viewer may assign courses to: 404 for a person the viewer may not see,
 * 403 for a person they can see who is not their trainee (a trainer in the manager's team).
 */
async function requireAssignableTrainee(viewer, userId) {
  const person = await findVisibleUser(viewer, userId);
  if (!canAssignCourse(viewer, person)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'You can assign courses only to your own trainees.' });
  }
  return person;
}

/** The course to assign: it must exist (404) and be published (409). */
async function requireAssignableCourse(courseId) {
  const course = mongoose.isValidObjectId(courseId) ? await Course.findById(courseId).lean() : null;
  if (!course) throw new ApiError({ status: 404, code: 'COURSE_NOT_FOUND', message: 'This course does not exist.', field: 'courseId' });
  if (course.status !== COURSE_STATUS.PUBLISHED) {
    throw new ApiError({ status: 409, code: 'COURSE_NOT_PUBLISHED', message: 'Only published courses can be assigned.', field: 'courseId' });
  }
  return course;
}

/** Why a trainee cannot get a course ({ code, reason }), from their existing enrollment, or null. */
function blockerOf(existing) {
  if (existing?.completedAt) return { code: 'COURSE_COMPLETED', reason: 'Already completed' };
  if (existing) return { code: 'ALREADY_ASSIGNED', reason: 'Already assigned' };
  return null;
}

/** The enrollments of these trainees for these courses, keyed "userId:courseId". */
async function existingPairs(userIds, courseIds) {
  const rows = await Enrollment.find({ userId: trusted(userIds), courseId: trusted(courseIds) }).select('userId courseId completedAt').lean();
  return new Map(rows.map((row) => [`${row.userId}:${row.courseId}`, row]));
}

/** The values an assignment form sends, as stored dates ("YYYY-MM-DD" → the start and the end of the day). */
const assignmentValues = (values) => ({
  startDate: startOfDay(values.startDate, TZ()),
  dueDate: endOfDay(values.dueDate, TZ()),
  priority: values.priority ?? 'normal',
  instructions: values.instructions ?? '',
});

/**
 * Creates enrollments and their path entries in ONE transaction.
 * items: [{ trainee, course, values (stored dates), groupId }]. Returns [{ enrollment, course, trainee }].
 * Two people assigning the same course at the same moment: the unique index refuses the
 * second, which answers 409 ALREADY_ASSIGNED and saves nothing.
 */
async function createEnrollments(viewer, items, now = new Date()) {
  if (items.length === 0) return [];
  let created = [];
  try {
    await mongoose.connection.transaction(async () => {
      created = [];
      const docs = await Enrollment.create(
        items.map(({ trainee, course, values, groupId = null }) => ({
          userId: trainee._id,
          courseId: course._id,
          source: sourceOf(viewer, groupId),
          groupId,
          assignedById: viewer._id,
          assignedAt: now,
          ...values,
        })),
        { ordered: true },
      );
      docs.forEach((enrollment, index) => created.push({ enrollment, course: items[index].course, trainee: items[index].trainee }));
      // The path entries of each trainee, in the order of the request.
      const byTrainee = new Map();
      for (const { enrollment, trainee } of created) {
        const key = String(trainee._id);
        if (!byTrainee.has(key)) byTrainee.set(key, { trainee, entries: [] });
        byTrainee.get(key).entries.push(entryForEnrollment(enrollment));
      }
      for (const { trainee, entries } of byTrainee.values()) await addPathEntries(trainee, entries, now);
    });
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError({ status: 409, code: 'ALREADY_ASSIGNED', message: 'Someone assigned one of these courses at the same moment. Load the page again.', field: 'courseId' });
    }
    throw error;
  }
  return created;
}

/**
 * Sends each trainee ONE email listing their new courses (after the commit).
 * created: [{ enrollment, course, trainee }]. Deactivated accounts get no email.
 */
function notifyNewCourses(viewer, created) {
  const byTrainee = new Map();
  for (const item of created) {
    const key = String(item.trainee._id);
    if (!byTrainee.has(key)) byTrainee.set(key, { trainee: item.trainee, courses: [] });
    byTrainee.get(key).courses.push({ title: item.course.title, dueDate: item.enrollment.dueDate, instructions: item.enrollment.instructions });
  }
  for (const { trainee, courses } of byTrainee.values()) {
    if (!mayEmail(trainee)) continue;
    // The email and a notification (Phase 8); a failure is logged and saved, never thrown.
    const count = courses.length;
    notifyLater({
      user: trainee,
      type: NOTIFICATION_TYPES.COURSE_ASSIGNED,
      title: count === 1 ? `New course: ${courses[0].title}` : `${count} new courses for you`,
      body: `${viewer.name} assigned you ${count === 1 ? `"${courses[0].title}"` : courses.map((course) => `"${course.title}"`).join(', ')}.`,
      link: '/path',
      email: { template: 'courseAssigned', data: { assignerName: viewer.name, courses } },
    });
  }
}

/** The department of each person as { id, name }, by department id. */
async function departmentsOf(people) {
  const rows = await Department.find({ _id: trusted(people.map((person) => person.departmentId)) }).select('name').lean();
  return new Map(rows.map((row) => [String(row._id), nameRef(row)]));
}

// ---------------------------------------------------------------------------
// One trainee
// ---------------------------------------------------------------------------

/**
 * GET /users/:userId/assignable-courses
 * The published courses, each with its state for this trainee (the "Add Course" search).
 * 200: { trainee: { id, name }, items: [{ id, title, description, level, levelLabel, categoryId, categoryLabel,
 *        lessonCount, durationMinutes, trainer, availability, reason }] }   availability: available | assigned | completed
 */
async function listAssignableCourses(viewer, userId) {
  const trainee = await requireAssignableTrainee(viewer, userId);
  const courses = await Course.find({ status: COURSE_STATUS.PUBLISHED }).collation({ locale: 'en' }).sort({ title: 1 }).lean();
  const [mine, trainers] = await Promise.all([
    Enrollment.find({ userId: trainee._id }).select('courseId completedAt').lean(),
    User.find({ _id: trusted(courses.map((course) => course.trainerId)) }).select('name').lean(),
  ]);
  const byCourse = new Map(mine.map((row) => [String(row.courseId), row]));
  const trainerOf = new Map(trainers.map((person) => [String(person._id), nameRef(person)]));
  const items = courses.map((course) => {
    const blocker = blockerOf(byCourse.get(String(course._id)));
    return {
      id: idOf(course),
      title: course.title,
      description: course.description ?? '',
      level: course.level ?? null,
      levelLabel: COURSE_LEVEL_LABELS[course.level] ?? null,
      categoryId: course.categoryId,
      categoryLabel: COURSE_CATEGORY_LABELS[course.categoryId] ?? course.categoryId,
      lessonCount: course.lessonCount,
      durationMinutes: course.durationMinutes,
      trainer: trainerOf.get(String(course.trainerId)) ?? null,
      availability: blocker?.code === 'COURSE_COMPLETED' ? 'completed' : blocker ? 'assigned' : 'available',
      reason: blocker?.reason ?? null,
    };
  });
  return { trainee: { id: idOf(trainee), name: trainee.name }, items };
}

/**
 * POST /users/:userId/enrollments   Body: { courseId, startDate, dueDate, priority, instructions }
 * 201: the enrollment   403   404 USER_NOT_FOUND, COURSE_NOT_FOUND   409 ALREADY_ASSIGNED, COURSE_COMPLETED, COURSE_NOT_PUBLISHED   422
 */
async function assignCourse(viewer, userId, values, { ctx }) {
  const trainee = await requireAssignableTrainee(viewer, userId);
  const course = await requireAssignableCourse(values.courseId);
  const blocker = blockerOf(await Enrollment.findOne({ userId: trainee._id, courseId: course._id }).select('completedAt').lean());
  if (blocker) {
    const message = blocker.code === 'COURSE_COMPLETED' ? `${trainee.name} already completed this course.` : `${trainee.name} already has this course.`;
    throw new ApiError({ status: 409, code: blocker.code, message, field: 'courseId' });
  }
  const now = new Date();
  const created = await createEnrollments(viewer, [{ trainee, course, values: assignmentValues(values) }], now);
  notifyNewCourses(viewer, created);
  await recordAudit({ actor: viewer, action: 'enrollment.create', target: { type: 'enrollment', id: created[0].enrollment._id }, changes: { traineeId: String(trainee._id), courseId: String(course._id) }, ctx });
  return toPublicEnrollment(created[0].enrollment, await enrollmentLookups([created[0].enrollment], { courses: [course] }), now);
}

// ---------------------------------------------------------------------------
// Many trainees
// ---------------------------------------------------------------------------

/**
 * GET /assignable-trainees
 * The active trainees this viewer may assign courses to, for the "Assign Course" form.
 * 200: { items: [{ id, name, employeeId, jobTitle, department, managerId }], departments: [{ id, name, count }] }
 */
async function listAssignableTrainees(viewer) {
  const scope = peopleScopeFilter(viewer);
  const people = scope
    ? (await User.find({ ...scope, role: ROLES.EMPLOYEE, status: USER_STATUS.ACTIVE }).collation({ locale: 'en' }).sort({ name: 1 })).filter((person) => canAssignCourse(viewer, person))
    : [];
  const departments = await departmentsOf(people);
  const items = people.map((person) => ({
    id: idOf(person),
    name: person.name,
    employeeId: person.employeeId ?? null,
    jobTitle: person.jobTitle,
    department: departments.get(String(person.departmentId)) ?? null,
    managerId: idOf(person.managerId),
  }));
  const counts = new Map();
  for (const item of items) {
    if (!item.department) continue;
    const entry = counts.get(item.department.id) ?? { ...item.department, count: 0 };
    entry.count += 1;
    counts.set(item.department.id, entry);
  }
  return { items, departments: [...counts.values()].sort((a, b) => a.name.localeCompare(b.name)) };
}

/** The users with these ids (valid ids only), by id. */
async function peopleById(ids) {
  const valid = ids.filter((id) => mongoose.isValidObjectId(id));
  const people = await User.find({ _id: trusted(valid) });
  return new Map(people.map((person) => [String(person._id), person]));
}

/**
 * POST /enrollments/bulk   Body: { courseId, traineeIds, startDate, dueDate, priority, instructions }
 * Each trainee is assigned or skipped (with the reason); one bad trainee does not stop the others.
 * 201: { course: { id, title }, assigned: [enrollment + trainee], skipped: [{ trainee: { id, name }, code, reason }] }
 */
async function assignCourseToTrainees(viewer, values, { ctx }) {
  const course = await requireAssignableCourse(values.courseId);
  const ids = [...new Set(values.traineeIds)];
  const people = await peopleById(ids);
  const existing = await existingPairs([...people.keys()], [course._id]);
  const stored = assignmentValues(values);
  const skipped = [];
  const toCreate = [];
  for (const id of ids) {
    const person = people.get(id);
    // A deactivated trainee the viewer can see: the reason says so (canAssignCourse refuses
    // every deactivated account since the security audit of 2026-12-15).
    if (person && isTrainee(person) && person.status !== USER_STATUS.ACTIVE && canViewProfile(viewer, person)) {
      skipped.push({ trainee: { id, name: person.name }, code: 'USER_DEACTIVATED', reason: 'Account deactivated' });
      continue;
    }
    // Not a trainee of the viewer (or no such user): skipped, with the same words for both.
    if (!person || !canViewProfile(viewer, person) || !canAssignCourse(viewer, person)) {
      skipped.push({ trainee: person && canViewProfile(viewer, person) ? { id, name: person.name } : unknownTrainee(id), code: 'FORBIDDEN', reason: 'Not your trainee' });
      continue;
    }
    if (person.status !== USER_STATUS.ACTIVE) {
      skipped.push({ trainee: { id, name: person.name }, code: 'USER_DEACTIVATED', reason: 'Account deactivated' });
      continue;
    }
    const blocker = blockerOf(existing.get(`${id}:${course._id}`));
    if (blocker) {
      skipped.push({ trainee: { id, name: person.name }, code: blocker.code, reason: blocker.reason });
      continue;
    }
    toCreate.push({ trainee: person, course, values: stored });
  }
  const now = new Date();
  const created = await createEnrollments(viewer, toCreate, now);
  notifyNewCourses(viewer, created);
  if (created.length > 0) {
    await recordAudit({ actor: viewer, action: 'enrollment.bulk', target: { type: 'course', id: course._id }, changes: { assigned: created.length, skipped: skipped.length }, ctx });
  }
  const lookups = await enrollmentLookups(created.map((item) => item.enrollment), { courses: [course] });
  return {
    course: { id: idOf(course), title: course.title },
    assigned: created.map(({ enrollment, trainee }) => ({ ...toPublicEnrollment(enrollment, lookups, now), trainee: { id: idOf(trainee), name: trainee.name } })),
    skipped,
  };
}

/**
 * POST /groups/:id/assignments   Body: { courses: [{ courseId, startDate, dueDate, instructions }], priority, traineeIds }
 * Each chosen member gets each course (in the chosen order) at the end of their path, marked
 * "From group". A member who already has a course is skipped for it: their own entry stays.
 * 201: { assigned: [{ trainee, course }], skipped: [{ trainee, course, reason }] }
 * 404 GROUP_NOT_FOUND, COURSE_NOT_FOUND   409 GROUP_ARCHIVED, COURSE_NOT_PUBLISHED   422
 */
async function assignCoursesToGroup(viewer, groupId, values, { ctx }) {
  const group = await requireGroup(viewer, groupId);
  if (group.status !== GROUP_STATUS.ACTIVE) throw new ApiError({ status: 409, code: 'GROUP_ARCHIVED', message: 'An archived group cannot get courses.' });

  const validCourseIds = values.courses.map((item) => item.courseId).filter((id) => mongoose.isValidObjectId(id));
  const found = new Map((await Course.find({ _id: trusted(validCourseIds) }).lean()).map((course) => [String(course._id), course]));
  const chosen = [];
  values.courses.forEach((item, index) => {
    const field = `courses.${index}.courseId`;
    const course = found.get(String(item.courseId));
    if (!course) throw new ApiError({ status: 404, code: 'COURSE_NOT_FOUND', message: 'A chosen course does not exist.', field });
    if (course.status !== COURSE_STATUS.PUBLISHED) throw new ApiError({ status: 409, code: 'COURSE_NOT_PUBLISHED', message: `“${course.title}” is not published.`, field });
    if (chosen.some((other) => String(other.course._id) === String(course._id))) {
      throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: `“${course.title}” is chosen twice.`, field });
    }
    chosen.push({ course, values: { ...assignmentValues({ ...item, priority: values.priority }) } });
  });

  const ids = [...new Set(values.traineeIds)];
  const members = new Set(group.memberIds.map(String));
  const people = await peopleById(ids);
  const existing = await existingPairs([...people.keys()], chosen.map(({ course }) => course._id));
  const skipped = [];
  const toCreate = [];
  for (const id of ids) {
    const person = people.get(id);
    if (!person || !members.has(id)) {
      skipped.push({ trainee: person && canViewProfile(viewer, person) ? { id, name: person.name } : { id, name: 'Unknown' }, course: null, reason: 'Not in this group' });
      continue;
    }
    if (person.status !== USER_STATUS.ACTIVE || !canAssignCourse(viewer, person)) {
      skipped.push({ trainee: { id, name: person.name }, course: null, reason: person.status !== USER_STATUS.ACTIVE ? 'Account deactivated' : 'Not your trainee' });
      continue;
    }
    for (const { course, values: stored } of chosen) {
      const row = existing.get(`${id}:${course._id}`);
      if (row) {
        skipped.push({
          trainee: { id, name: person.name },
          course: { id: idOf(course), title: course.title },
          reason: row.completedAt ? 'Already completed' : 'Already has this course (their own entry stays)',
        });
        continue;
      }
      toCreate.push({ trainee: person, course, values: stored, groupId: group._id });
    }
  }
  const now = new Date();
  const created = await createEnrollments(viewer, toCreate, now);
  await Group.updateOne({ _id: group._id }, { $set: { updatedAt: now } });
  notifyNewCourses(viewer, created);
  if (created.length > 0) {
    await recordAudit({ actor: viewer, action: 'group.assign', target: { type: 'group', id: group._id }, changes: { assigned: created.length, skipped: skipped.length }, ctx });
  }
  return {
    assigned: created.map(({ trainee, course }) => ({ trainee: { id: idOf(trainee), name: trainee.name }, course: { id: idOf(course), title: course.title } })),
    skipped,
  };
}

// ---------------------------------------------------------------------------
// Lists
// ---------------------------------------------------------------------------

/**
 * GET /courses/:courseId/assignments
 * Who has the course, with their status. The course's trainer and admins see every row;
 * other staff see the rows of the people they may see.
 * 200: { course: { id, title, status }, items: [enrollment + trainee { id, name, employeeId, department, isTrainee }],
 *        summary: { total, notStarted, inProgress, completed, overdue, awaitingReview } }   404 COURSE_NOT_FOUND
 */
async function listCourseAssignments(viewer, courseId) {
  const course = mongoose.isValidObjectId(courseId) ? await Course.findById(courseId).lean() : null;
  const isOwner = Boolean(course) && (viewer.role === ROLES.ADMIN || String(course.trainerId) === String(viewer._id));
  // Another trainer's draft is not shown, not even its title (security audit 2026-12-15, finding L-6).
  if (!course || (!isOwner && course.status === COURSE_STATUS.DRAFT)) {
    throw new ApiError({ status: 404, code: 'COURSE_NOT_FOUND', message: 'This course does not exist.' });
  }
  const rows = await Enrollment.find({ courseId: course._id }).lean();
  const people = await peopleById(rows.map((row) => String(row.userId)));
  const visible = rows.filter((row) => {
    const person = people.get(String(row.userId));
    return person && (isOwner || canViewProfile(viewer, person));
  });
  const [lookups, departments] = await Promise.all([enrollmentLookups(visible, { courses: [course] }), departmentsOf([...people.values()])]);
  const now = new Date();
  const items = visible
    .map((row) => {
      const person = people.get(String(row.userId));
      return {
        ...toPublicEnrollment(row, lookups, now),
        trainee: { id: idOf(person), name: person.name, employeeId: person.employeeId ?? null, department: departments.get(String(person.departmentId)) ?? null, isTrainee: isTrainee(person) },
      };
    })
    .sort((a, b) => a.trainee.name.localeCompare(b.trainee.name));
  return {
    course: { id: idOf(course), title: course.title, status: course.status },
    items,
    summary: { ...summaryOf(items), awaitingReview: items.filter((item) => item.awaitingReview).length },
  };
}

/**
 * The enrollments a viewer may see in the assignment lists: admin all; manager their team;
 * trainer their trainees and everyone in their own courses. Only rows of trainees.
 * Returns [{ row, person, course }].
 */
async function visibleAssignmentRows(viewer) {
  let filter = {};
  if (viewer.role !== ROLES.ADMIN) {
    const scope = peopleScopeFilter(viewer);
    const managed = (await User.find({ ...scope, role: ROLES.EMPLOYEE }).select('_id role managerId trainerId status')).filter((person) => canAssignCourse(viewer, person));
    const or = [{ userId: trusted(managed.map((person) => person._id)) }];
    if (viewer.role === ROLES.TRAINER) {
      const own = await Course.find({ trainerId: viewer._id }).select('_id').lean();
      or.push({ courseId: trusted(own.map((course) => course._id)) });
    }
    filter = { $or: or };
  }
  const rows = await Enrollment.find(mongoose.trusted(filter)).lean();
  const [people, courses] = await Promise.all([
    peopleById([...new Set(rows.map((row) => String(row.userId)))]),
    Course.find({ _id: trusted(rows.map((row) => row.courseId)) }).lean(),
  ]);
  const courseMap = new Map(courses.map((course) => [String(course._id), course]));
  return {
    courses,
    entries: rows
      .map((row) => ({ row, person: people.get(String(row.userId)), course: courseMap.get(String(row.courseId)) }))
      .filter(({ person, course }) => person && course && isTrainee(person)),
  };
}

/**
 * GET /assignments?search=&courseId=&groupId=&status=
 * Every course assignment the viewer may see: who received each course, how, and how far they are.
 * 200: { items: [{ id, trainee, course, assignedBy, assignedAt, startDate, dueDate, priority, source, sourceLabel,
 *        group, status, progressPercent, isOverdue, awaitingReview }], summary, filters: { courses, groups } }
 */
async function listAssignments(viewer, { search = '', courseId = '', groupId = '', status = '' } = {}) {
  const { entries: all, courses } = await visibleAssignmentRows(viewer);
  const groupIds = [...new Set(all.map(({ row }) => row.groupId).filter(Boolean).map(String))];
  const [lookups, groups, departments] = await Promise.all([
    enrollmentLookups(all.map(({ row }) => row), { courses }),
    Group.find({ _id: trusted(groupIds) }).select('name').lean(),
    departmentsOf(all.map(({ person }) => person)),
  ]);
  const groupName = new Map(groups.map((group) => [String(group._id), group.name]));
  const now = new Date();
  const text = search.trim().toLowerCase();
  const items = all
    .filter(({ row }) => !courseId || String(row.courseId) === courseId)
    .filter(({ row }) => !groupId || String(row.groupId) === groupId)
    .map(({ row, person, course }) => {
      const view = toPublicEnrollment(row, lookups, now);
      const group = row.groupId ? { id: String(row.groupId), name: groupName.get(String(row.groupId)) ?? 'A group' } : null;
      return {
        id: idOf(row),
        trainee: { id: idOf(person), name: person.name, employeeId: person.employeeId ?? null, department: departments.get(String(person.departmentId)) ?? null },
        course: { id: idOf(course), title: course.title },
        assignedBy: view.assignedBy ?? personRef(null),
        assignedAt: view.assignedAt,
        startDate: view.startDate,
        dueDate: view.dueDate,
        priority: view.priority,
        source: row.source,
        sourceLabel: group ? `Group: ${group.name}` : (ENROLLMENT_SOURCE_LABELS[row.source] ?? 'Assigned'),
        group,
        status: view.status,
        progressPercent: view.progressPercent,
        isOverdue: view.isOverdue,
        awaitingReview: Boolean(row.awaitingReview),
      };
    })
    .filter((item) => !status || (status === 'overdue' ? item.isOverdue : item.status === status))
    .filter((item) => !text || [item.trainee.name, item.course.title, item.trainee.employeeId ?? ''].some((value) => value.toLowerCase().includes(text)))
    .sort((a, b) => (b.assignedAt ?? '').localeCompare(a.assignedAt ?? ''));
  const unique = (list) => [...new Map(list.map((entry) => [entry.id, entry])).values()].sort((a, b) => a.name.localeCompare(b.name));
  return {
    items,
    summary: summaryOf(items),
    filters: {
      courses: unique(all.map(({ course }) => ({ id: idOf(course), name: course.title }))),
      groups: unique(all.filter(({ row }) => row.groupId).map(({ row }) => ({ id: String(row.groupId), name: groupName.get(String(row.groupId)) ?? 'A group' }))),
    },
  };
}

module.exports = {
  listAssignableCourses,
  assignCourse,
  listAssignableTrainees,
  assignCourseToTrainees,
  assignCoursesToGroup,
  listCourseAssignments,
  listAssignments,
  notifyNewCourses,
};
