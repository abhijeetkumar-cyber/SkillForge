/**
 * Learning paths (Phase 6): the mock's client/src/services/trainingPathService.js.
 *
 *   GET    /learning-paths?search=              listPaths          staff: the paths of the trainees they manage
 *   GET    /users/:id/learning-path             getTraineePath     the published path, the draft and the state
 *   PUT    /users/:id/learning-path/draft       savePathDraft
 *   POST   /users/:id/learning-path/publish     publishPath
 *   DELETE /users/:id/learning-path/draft       discardPathDraft
 *   GET    /path-templates                      listPathTemplates
 *   GET    /users/me/learning-path              getMyPath          the trainee's own path, top to bottom
 *
 * Every trainee has one path: the ordered list of all their courses. The order is the
 * order the trainee works in, and a course opens when the course before it is completed
 * (the default), at once, or when chosen courses are completed. A locked course answers
 * 403 COURSE_LOCKED (requireCourseOpen, used by the course page and the lessons).
 *
 * Reading never writes: a trainee without a saved path gets the default path in memory.
 * Every course assignment adds its entry in the same transaction (addPathEntries), so the
 * entries and the enrollments always agree.
 */

const mongoose = require('mongoose');
const { LearningPath, Enrollment, Course, User, Group, ActivityProgress, QuizAttempt, Submission } = require('../models');
const { ROLES, COURSE_STATUS, UNLOCK_MODES, COURSE_CATEGORY_LABELS, USER_STATUS, ENROLLMENT_SOURCES } = require('../models/enums');
const { env } = require('../config/env');
const { ApiError } = require('../utils/ApiError');
const { startOfDay, endOfDay, toDateText } = require('../utils/dates');
const { isTrainee, canAssignCourse, findVisibleUser, peopleScopeFilter } = require('./access.service');
const { enrollmentLookups, toPublicEnrollment, trusted } = require('./enrollmentView');
const usage = require('./courseUsage.service');
const { recordAudit } = require('./audit.service');
const { idOf, iso, nameRef } = require('./presenters');
const pathTemplates = require('../data/pathTemplates.json');

const TZ = () => env.APP_TIMEZONE;
const REMOVED_COURSE = 'A removed course';

const pathChanged = () =>
  new ApiError({ status: 409, code: 'PATH_CHANGED', message: 'Someone else changed this learning path at the same moment. Load it again and repeat your change.' });
const noChanges = () => new ApiError({ status: 409, code: 'NO_CHANGES', message: 'There are no unpublished changes.' });

/** "Rahul's learning path": the name of a new path. */
const defaultPathName = (trainee) => `${trainee.name.split(' ')[0]}'s learning path`;

/** The source of an enrollment made by this viewer: a group overrides the role. */
function sourceOf(viewer, groupId = null) {
  if (groupId) return 'group';
  if (viewer.role === ROLES.MANAGER) return 'manager';
  if (viewer.role === ROLES.ADMIN) return 'admin';
  return 'trainer';
}

/** The order of courses before a path existed: completed first, then the due date, then the assigned date. */
function legacyOrder(rows) {
  const time = (date, fallback) => (date ? new Date(date).getTime() : fallback);
  const done = rows.filter((row) => row.completedAt).sort((a, b) => time(a.completedAt) - time(b.completedAt));
  const open = rows
    .filter((row) => !row.completedAt)
    .sort((a, b) => time(a.dueDate, Infinity) - time(b.dueDate, Infinity) || time(a.assignedAt, 0) - time(b.assignedAt, 0) || String(a._id).localeCompare(String(b._id)));
  return [...done, ...open];
}

/** A path entry for an enrollment (the mock's entryForEnrollment). */
function entryForEnrollment(row) {
  return {
    _id: new mongoose.Types.ObjectId(),
    courseId: row.courseId,
    priority: row.priority ?? 'normal',
    startDate: row.startDate ?? null,
    dueDate: row.dueDate ?? null,
    instructions: row.instructions ?? '',
    unlock: UNLOCK_MODES.PREVIOUS,
    prerequisiteCourseIds: [],
    source: row.groupId ? { type: 'group', groupId: row.groupId } : { type: 'individual', groupId: null },
    customized: false,
    addedAt: row.assignedAt ?? new Date(),
  };
}

/** A new path document (not saved). */
const newPath = (trainee, now = new Date()) =>
  new LearningPath({ traineeId: trainee._id, name: defaultPathName(trainee), description: '', goals: '', entries: [], draft: null, publishedAt: now });

/**
 * Adds courses to the end of a trainee's path (and of its draft), making the path when
 * there is none. Call it INSIDE the transaction that creates the enrollments.
 * entries: plain entries (entryForEnrollment). __v goes up, so an editor's save that
 * started before this change answers 409 PATH_CHANGED instead of dropping these courses.
 */
async function addPathEntries(trainee, entries, now = new Date()) {
  if (entries.length === 0) return;
  // $push does not run the model's 60-course rule, so check it here (security audit 2026-12-15):
  // a path over the limit could no longer be saved in the path editor.
  const current = await LearningPath.findOne({ traineeId: trainee._id }).select('entries._id').lean();
  if ((current?.entries.length ?? 0) + entries.length > LearningPath.MAX_ENTRIES) {
    throw new ApiError({
      status: 409,
      code: 'PATH_FULL',
      message: `${trainee.name}'s learning path has the most courses it can hold (${LearningPath.MAX_ENTRIES}). Remove a course from the path first.`,
    });
  }
  await LearningPath.updateOne(
    { traineeId: trainee._id },
    {
      $setOnInsert: { name: defaultPathName(trainee), description: '', goals: '', draft: null, publishedAt: now },
      $push: { entries: { $each: entries } },
      $inc: { __v: 1 },
    },
    { upsert: true },
  );
  await LearningPath.updateOne({ traineeId: trainee._id, draft: mongoose.trusted({ $ne: null }) }, { $push: { 'draft.entries': { $each: entries } } });
}

// ---------------------------------------------------------------------------
// Reading paths: everything a list of trainees needs in a few queries.
// ---------------------------------------------------------------------------

/**
 * The paths, enrollments, courses, groups and names of these trainees.
 * extraCourseIds: courses a draft names that the trainee does not have yet.
 */
async function loadPathData(trainees, { extraCourseIds = [] } = {}) {
  const traineeIds = trainees.map((trainee) => trainee._id);
  const [paths, enrollments] = await Promise.all([
    LearningPath.find({ traineeId: trusted(traineeIds) }),
    Enrollment.find({ userId: trusted(traineeIds) }).lean(),
  ]);
  const entriesOf = (path) => [...path.entries, ...(path.draft?.entries ?? [])];
  const courseIds = [
    ...enrollments.map((row) => row.courseId),
    ...paths.flatMap((path) => entriesOf(path).flatMap((entry) => [entry.courseId, ...entry.prerequisiteCourseIds])),
    ...extraCourseIds,
  ];
  const courses = await Course.find({ _id: trusted(courseIds) }).lean();
  const groupIds = paths.flatMap((path) => entriesOf(path).map((entry) => entry.source?.groupId));
  const [lookups, groups, submitted] = await Promise.all([
    enrollmentLookups(enrollments, { courses }),
    Group.find({ _id: trusted(groupIds) }).select('name').lean(),
    // Two queries for all the trainees together (audit 2026-12-15: it was two per trainee).
    usage.submittedCourseIdsByUser(traineeIds),
  ]);
  // The enrollments of each trainee, grouped in one pass (not one filter of the whole list per trainee).
  const enrollmentsByTrainee = new Map(traineeIds.map((id) => [String(id), []]));
  for (const row of enrollments) enrollmentsByTrainee.get(String(row.userId))?.push(row);
  return {
    paths: new Map(paths.map((path) => [String(path.traineeId), path])),
    enrollments: enrollmentsByTrainee,
    courses: lookups.courses,
    lookups,
    groups: new Map(groups.map((group) => [String(group._id), group.name])),
    submitted,
  };
}

/**
 * The path of a trainee as plain data: the saved path, or the default one, with the
 * courses the trainee has that are not in it yet added at the end (the mock's ensurePath()).
 */
function pathOf(trainee, data) {
  const saved = data.paths.get(String(trainee._id));
  const rows = data.enrollments.get(String(trainee._id)) ?? [];
  const path = saved
    ? saved.toObject()
    : { traineeId: trainee._id, name: defaultPathName(trainee), description: '', goals: '', entries: [], draft: null, publishedAt: null, updatedAt: null, updatedById: null };
  const inPath = new Set(path.entries.map((entry) => String(entry.courseId)));
  const missing = legacyOrder(rows.filter((row) => !inPath.has(String(row.courseId)))).map(entryForEnrollment);
  path.entries = [...path.entries, ...missing];
  if (path.draft) path.draft = { ...path.draft, entries: [...path.draft.entries, ...missing] };
  return path;
}

/** The courses that must be completed before this entry opens. */
function prerequisitesOf(entries, index) {
  const entry = entries[index];
  if (entry.unlock === UNLOCK_MODES.ALWAYS) return [];
  if (entry.unlock === UNLOCK_MODES.CUSTOM) {
    return entry.prerequisiteCourseIds.map(String).filter((id) => entries.some((other) => String(other.courseId) === id));
  }
  return index > 0 ? [String(entries[index - 1].courseId)] : [];
}

const titleOf = (data, courseId) => data.courses.get(String(courseId))?.title ?? REMOVED_COURSE;
const courseRef = (data, courseId) => ({ id: String(courseId), title: titleOf(data, courseId) });
const groupNameOf = (data, entry) => (entry.source?.type === 'group' ? (data.groups.get(String(entry.source.groupId)) ?? 'A group') : null);
const sourceOut = (entry) => ({ type: entry.source?.type ?? 'individual', ...(entry.source?.type === 'group' ? { groupId: idOf(entry.source.groupId) } : {}) });

/**
 * The path as the trainee follows it, top to bottom (the mock's buildPathState()).
 * Each item has a state: completed | current (the first open course) | open | locked (lockedBy lists the courses to finish first).
 */
function buildPathState(person, data, now = new Date()) {
  const path = pathOf(person, data);
  const rows = data.enrollments.get(String(person._id)) ?? [];
  const byCourse = new Map(rows.map((row) => [String(row.courseId), row]));
  const done = new Set(rows.filter((row) => row.completedAt).map((row) => String(row.courseId)));
  let currentFound = false;
  const items = path.entries
    .map((entry, index) => ({ entry, index, course: data.courses.get(String(entry.courseId)), enrollment: byCourse.get(String(entry.courseId)) }))
    .filter((item) => item.course && item.enrollment)
    .map((item) => {
      const prerequisites = prerequisitesOf(path.entries, item.index);
      const missing = prerequisites.filter((courseId) => !done.has(courseId));
      let state = 'completed';
      if (!item.enrollment.completedAt) {
        if (missing.length > 0) state = 'locked';
        else if (!currentFound) {
          state = 'current';
          currentFound = true;
        } else state = 'open';
      }
      return {
        entryId: idOf(item.entry),
        position: item.index + 1,
        state,
        lockedBy: missing.map((courseId) => courseRef(data, courseId)),
        prerequisites: prerequisites.map((courseId) => courseRef(data, courseId)),
        course: {
          id: idOf(item.course),
          title: item.course.title,
          description: item.course.description,
          categoryLabel: COURSE_CATEGORY_LABELS[item.course.categoryId] ?? item.course.categoryId,
          durationMinutes: item.course.durationMinutes,
          trainer: nameRef(data.lookups.people.get(String(item.course.trainerId))),
        },
        enrollment: toPublicEnrollment(item.enrollment, data.lookups, now),
        priority: item.entry.priority,
        instructions: item.entry.instructions,
        source: sourceOut(item.entry),
        groupName: groupNameOf(data, item.entry),
      };
    });
  const current = items.find((item) => item.state === 'current') ?? null;
  return {
    name: path.name,
    description: path.description,
    goals: path.goals ? path.goals.split('\n').map((line) => line.trim()).filter(Boolean) : [],
    publishedAt: iso(path.publishedAt),
    items,
    current,
    completedCount: items.filter((item) => item.state === 'completed').length,
    total: items.length,
  };
}

/** The path state of one person (loads what it needs). */
async function pathStateOf(person, now = new Date()) {
  return buildPathState(person, await loadPathData([person]), now);
}

/**
 * The path lock: a trainee cannot open a locked course yet (403 COURSE_LOCKED).
 * Other roles are not on a path; a course the trainee does not have passes here
 * (its own rule answers that).
 */
async function requireCourseOpen(user, courseId, now = new Date()) {
  if (!isTrainee(user)) return;
  const { items } = await pathStateOf(user, now);
  const item = items.find((candidate) => candidate.course.id === String(courseId));
  if (item?.state === 'locked') {
    const names = item.lockedBy.map((course) => `“${course.title}”`).join(' and ');
    throw new ApiError({ status: 403, code: 'COURSE_LOCKED', message: `Complete ${names} first. This course opens after that.` });
  }
}

// ---------------------------------------------------------------------------
// The path editor.
// ---------------------------------------------------------------------------

/** The trainee whose path the viewer may see and change: 404 (not visible) or 403 (not theirs to manage). */
async function requireManagedTrainee(viewer, traineeId) {
  const person = await findVisibleUser(viewer, traineeId);
  if (!canAssignCourse(viewer, person)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'You can manage the learning path of your own trainees only.' });
  }
  return person;
}

/** true when the trainee has started this course: lessons done, completed, a graded quiz try or work handed in. */
function hasStarted(data, trainee, courseId) {
  const row = (data.enrollments.get(String(trainee._id)) ?? []).find((candidate) => String(candidate.courseId) === String(courseId));
  if (!row) return false;
  return row.completedLessonCount > 0 || Boolean(row.completedAt) || data.submitted.get(String(trainee._id))?.has(String(courseId));
}

/** An entry with its course and the trainee's progress, for the editor (dates as "YYYY-MM-DD"). */
function toEditorEntry(trainee, entry, data, now) {
  const course = data.courses.get(String(entry.courseId));
  const row = (data.enrollments.get(String(trainee._id)) ?? []).find((candidate) => String(candidate.courseId) === String(entry.courseId));
  return {
    id: idOf(entry),
    courseId: String(entry.courseId),
    priority: entry.priority,
    startDate: toDateText(entry.startDate, TZ()),
    dueDate: toDateText(entry.dueDate, TZ()),
    instructions: entry.instructions,
    unlock: entry.unlock,
    prerequisiteCourseIds: entry.prerequisiteCourseIds.map(String),
    source: sourceOut(entry),
    customized: Boolean(entry.customized),
    addedAt: iso(entry.addedAt),
    course: course
      ? { id: idOf(course), title: course.title, status: course.status, categoryLabel: COURSE_CATEGORY_LABELS[course.categoryId] ?? course.categoryId, durationMinutes: course.durationMinutes }
      : { id: String(entry.courseId), title: REMOVED_COURSE, status: COURSE_STATUS.ARCHIVED },
    enrollment: row ? toPublicEnrollment(row, data.lookups, now) : null,
    canRemove: !hasStarted(data, trainee, entry.courseId),
    groupName: groupNameOf(data, entry),
  };
}

/** The editor view of a path (the mock's toEditorPath()). */
async function editorView(viewer, trainee, now = new Date()) {
  const saved = await LearningPath.findOne({ traineeId: trainee._id });
  const draftIds = saved?.draft?.entries.map((entry) => entry.courseId) ?? [];
  const data = await loadPathData([trainee], { extraCourseIds: draftIds });
  const path = pathOf(trainee, data);
  const [trainer, manager, updatedBy] = await Promise.all(
    [trainee.trainerId, trainee.managerId, path.updatedById].map((id) => (id ? User.findById(id).select('name').lean() : null)),
  );
  return {
    trainee: { id: idOf(trainee), name: trainee.name, jobTitle: trainee.jobTitle, trainer: nameRef(trainer), manager: nameRef(manager) },
    path: { name: path.name, description: path.description, goals: path.goals, publishedAt: iso(path.publishedAt), updatedAt: iso(path.updatedAt), updatedBy: nameRef(updatedBy) },
    entries: path.entries.map((entry) => toEditorEntry(trainee, entry, data, now)),
    draft: path.draft
      ? {
          name: path.draft.name,
          description: path.draft.description,
          goals: path.draft.goals,
          entries: path.draft.entries.map((entry) => toEditorEntry(trainee, entry, data, now)),
          updatedAt: iso(path.draft.updatedAt),
        }
      : null,
    state: buildPathState(trainee, data, now),
    permissions: { canEdit: canAssignCourse(viewer, trainee) },
  };
}

/**
 * The saved path document of a trainee, made (not saved yet) when there is none, with
 * the courses the trainee has that are not in it added at the end.
 */
async function pathDocumentOf(trainee) {
  const doc = (await LearningPath.findOne({ traineeId: trainee._id })) ?? newPath(trainee, null);
  const rows = await Enrollment.find({ userId: trainee._id }).lean();
  const inPath = new Set(doc.entries.map((entry) => String(entry.courseId)));
  for (const row of legacyOrder(rows.filter((candidate) => !inPath.has(String(candidate.courseId))))) {
    const entry = entryForEnrollment(row);
    doc.entries.push(entry);
    if (doc.draft) doc.draft.entries.push(entry);
  }
  return doc;
}

/** Saves a path; a save that lost a race (optimisticConcurrency) answers 409 PATH_CHANGED. */
async function savePath(doc) {
  try {
    await doc.save();
  } catch (error) {
    if (error.name === 'VersionError' || error.code === 11000) throw pathChanged();
    throw error;
  }
}

/** GET /users/:id/learning-path → the editor view   403 / 404 */
async function getTraineePath(viewer, traineeId) {
  const trainee = await requireManagedTrainee(viewer, traineeId);
  return editorView(viewer, trainee);
}

/** The fields of an entry that a group change would set: a change marks a group entry "customized". */
const comparable = (entry) =>
  JSON.stringify([toDateText(entry.startDate, TZ()), toDateText(entry.dueDate, TZ()), entry.instructions, entry.priority, entry.unlock, entry.prerequisiteCourseIds.map(String)]);

/**
 * PUT /users/:id/learning-path/draft   Body: { name, description, goals, entries }
 * Saves the draft. Every course exists and is published (or the trainee already has it),
 * no course twice, a started course is not removed (409 ENTRY_IN_PROGRESS), prerequisites
 * are in the path. Group entries that the editor changes are marked "customized".
 * 404 COURSE_NOT_FOUND   409 COURSE_NOT_PUBLISHED, DUPLICATE_COURSE, ENTRY_IN_PROGRESS, PATH_CHANGED   422
 */
async function savePathDraft(viewer, traineeId, values) {
  const trainee = await requireManagedTrainee(viewer, traineeId);
  const doc = await pathDocumentOf(trainee);
  const validIds = values.entries.map((entry) => entry.courseId).filter((id) => mongoose.isValidObjectId(id));
  const data = await loadPathData([trainee], { extraCourseIds: validIds });
  const has = new Set((data.enrollments.get(String(trainee._id)) ?? []).map((row) => String(row.courseId)));

  const seen = new Set();
  values.entries.forEach((entry, index) => {
    const field = `entries.${index}.courseId`;
    const course = mongoose.isValidObjectId(entry.courseId) ? data.courses.get(String(entry.courseId)) : null;
    if (!course) throw new ApiError({ status: 404, code: 'COURSE_NOT_FOUND', message: 'A course in the path does not exist.', field });
    if (!has.has(String(course._id)) && course.status !== COURSE_STATUS.PUBLISHED) {
      throw new ApiError({ status: 409, code: 'COURSE_NOT_PUBLISHED', message: `“${course.title}” is not published, so it cannot be added.`, field });
    }
    if (seen.has(String(course._id))) throw new ApiError({ status: 409, code: 'DUPLICATE_COURSE', message: `“${course.title}” is in the path twice.`, field });
    seen.add(String(course._id));
  });

  // A course the trainee started stays in the path (its progress is kept).
  for (const old of doc.entries) {
    if (seen.has(String(old.courseId)) || !hasStarted(data, trainee, old.courseId)) continue;
    throw new ApiError({
      status: 409,
      code: 'ENTRY_IN_PROGRESS',
      message: `${trainee.name} has started “${titleOf(data, old.courseId)}”, so it stays in the path. Their progress is kept.`,
    });
  }

  const base = doc.draft?.entries ?? doc.entries;
  const findIn = (list, courseId) => list.find((candidate) => String(candidate.courseId) === String(courseId));
  const now = new Date();
  const entries = values.entries.map((entry) => {
    const before = findIn(base, entry.courseId) ?? findIn(doc.entries, entry.courseId);
    const next = {
      _id: before?._id ?? new mongoose.Types.ObjectId(),
      courseId: new mongoose.Types.ObjectId(String(entry.courseId)),
      priority: entry.priority,
      startDate: startOfDay(entry.startDate, TZ()),
      dueDate: endOfDay(entry.dueDate, TZ()),
      instructions: entry.instructions,
      unlock: entry.unlock,
      prerequisiteCourseIds:
        entry.unlock === UNLOCK_MODES.CUSTOM
          ? [...new Set(entry.prerequisiteCourseIds)].filter((id) => seen.has(id) && id !== String(entry.courseId)).map((id) => new mongoose.Types.ObjectId(id))
          : [],
      source: before?.source?.type === 'group' ? { type: 'group', groupId: before.source.groupId } : { type: 'individual', groupId: null },
      customized: before?.customized ?? false,
      addedAt: before?.addedAt ?? now,
    };
    if (before && next.source.type === 'group' && comparable(before) !== comparable(next)) next.customized = true;
    return next;
  });

  doc.draft = { name: values.name, description: values.description, goals: values.goals, entries, updatedAt: now };
  doc.updatedById = viewer._id;
  await savePath(doc);
  return editorView(viewer, trainee, now);
}

/**
 * POST /users/:id/learning-path/publish
 * The draft becomes the path, in one transaction: new courses are assigned (enrollments with
 * the dates, priority and note), removed courses that were never started lose their enrollment,
 * changed dates and notes update the enrollment. 409 NO_CHANGES when there is no draft.
 * Returns { view, created } (created: the new enrollments, for the email).
 */
async function publishPath(viewer, traineeId, { ctx }) {
  const trainee = await requireManagedTrainee(viewer, traineeId);
  const now = new Date();
  let created = [];
  let removedCount = 0;
  await mongoose.connection.transaction(async () => {
    created = [];
    removedCount = 0;
    const doc = await pathDocumentOf(trainee);
    if (!doc.draft) throw noChanges();
    const keep = new Set(doc.draft.entries.map((entry) => String(entry.courseId)));
    for (const old of doc.entries) {
      if (keep.has(String(old.courseId))) continue;
      // A graded quiz try or a hand-in means the course was started: it stays (Phase 7).
      const pair = { userId: trainee._id, courseId: old.courseId };
      if ((await QuizAttempt.exists(pair)) || (await Submission.exists(pair))) continue;
      // Only an admin may remove a mandatory course or one an admin assigned (security audit
      // 2026-12-15, finding H-1): a trainer or manager must not drop compliance training.
      if (viewer.role !== ROLES.ADMIN) {
        const enrollment = await Enrollment.findOne(pair).select('source assignedById').lean();
        const byAdmin = enrollment?.assignedById ? await User.exists({ _id: enrollment.assignedById, role: ROLES.ADMIN }) : null;
        if (enrollment && ([ENROLLMENT_SOURCES.MANDATORY, ENROLLMENT_SOURCES.ADMIN].includes(enrollment.source) || byAdmin)) {
          const course = await Course.findById(old.courseId).select('title').lean();
          throw new ApiError({
            status: 403,
            code: 'ASSIGNMENT_PROTECTED',
            message: `"${course?.title ?? REMOVED_COURSE}" is mandatory or was assigned by an admin. Only an admin can remove it from the path.`,
          });
        }
      }
      const result = await Enrollment.deleteOne({ ...pair, completedAt: null, completedLessonCount: 0 });
      // The open times of activities of a removed course go with it.
      if (result.deletedCount === 1) await ActivityProgress.deleteMany(pair);
      removedCount += result.deletedCount;
    }
    const courses = new Map(
      (await Course.find({ _id: trusted(doc.draft.entries.map((entry) => entry.courseId)) }).lean()).map((course) => [String(course._id), course]),
    );
    const rows = new Map((await Enrollment.find({ userId: trainee._id }).lean()).map((row) => [String(row.courseId), row]));
    for (const entry of doc.draft.entries) {
      const course = courses.get(String(entry.courseId));
      const row = rows.get(String(entry.courseId));
      if (!row) {
        if (course?.status !== COURSE_STATUS.PUBLISHED) {
          throw new ApiError({ status: 409, code: 'COURSE_NOT_PUBLISHED', message: `“${course?.title ?? 'A course'}” is not published any more. Remove it from the path.` });
        }
        const groupId = entry.source?.type === 'group' ? entry.source.groupId : null;
        const [enrollment] = await Enrollment.create([
          {
            userId: trainee._id,
            courseId: course._id,
            source: sourceOf(viewer, groupId),
            groupId,
            assignedById: viewer._id,
            assignedAt: now,
            startDate: entry.startDate,
            dueDate: entry.dueDate,
            priority: entry.priority,
            instructions: entry.instructions,
          },
        ]);
        created.push({ enrollment, course });
      } else if (!row.completedAt) {
        await Enrollment.updateOne(
          { _id: row._id },
          { $set: { startDate: entry.startDate, dueDate: entry.dueDate, priority: entry.priority, instructions: entry.instructions } },
        );
      }
    }
    doc.name = doc.draft.name;
    doc.description = doc.draft.description;
    doc.goals = doc.draft.goals;
    doc.entries = doc.draft.entries.map((entry) => (entry.toObject ? entry.toObject() : entry));
    doc.draft = null;
    doc.publishedAt = now;
    doc.updatedById = viewer._id;
    await savePath(doc);
  });
  await recordAudit({
    actor: viewer,
    action: 'path.publish',
    target: { type: 'user', id: trainee._id },
    changes: { assigned: created.length, removed: removedCount },
    ctx,
  });
  return { view: await editorView(viewer, trainee, now), created, trainee };
}

/** DELETE /users/:id/learning-path/draft → the editor view   409 NO_CHANGES */
async function discardPathDraft(viewer, traineeId) {
  const trainee = await requireManagedTrainee(viewer, traineeId);
  const doc = await LearningPath.findOne({ traineeId: trainee._id });
  if (!doc?.draft) throw noChanges();
  doc.draft = null;
  await savePath(doc);
  return editorView(viewer, trainee);
}

/** The active and deactivated trainees this viewer manages, with an optional name search. */
async function managedTrainees(viewer, search = '') {
  const scope = peopleScopeFilter(viewer);
  if (!scope) return [];
  const filter = { ...scope, role: ROLES.EMPLOYEE };
  const people = await User.find(filter).collation({ locale: 'en' }).sort({ name: 1 });
  const text = search.trim().toLowerCase();
  return people.filter((person) => canAssignCourse(viewer, person) && (!text || person.name.toLowerCase().includes(text)));
}

/**
 * GET /learning-paths?search=
 * The paths of the trainees the viewer manages (admin: every active trainee).
 * 200: { items: [{ trainee, name, courseCount, completedCount, current, hasDraft, updatedAt, publishedAt }] }
 */
async function listPaths(viewer, { search = '' } = {}) {
  const people = await managedTrainees(viewer, search);
  const data = await loadPathData(people);
  const now = new Date();
  const items = people.map((person) => {
    const state = buildPathState(person, data, now);
    const path = pathOf(person, data);
    return {
      trainee: { id: idOf(person), name: person.name, jobTitle: person.jobTitle },
      name: path.name,
      courseCount: state.total,
      completedCount: state.completedCount,
      current: state.current ? { id: state.current.course.id, title: state.current.course.title } : null,
      hasDraft: Boolean(path.draft),
      updatedAt: iso(path.updatedAt),
      publishedAt: iso(path.publishedAt),
    };
  });
  return { items };
}

/**
 * GET /path-templates
 * The 17 career tracks as path templates (decision D9). Each lists the titles of the courses
 * the mock links to it (src/data/pathTemplates.json); the API names the courses with those
 * titles (titles are unique, case ignored). courses: only the published ones, as in the mock.
 * 200: { items: [{ id, name, summary, plannedTitles, courseIds, courses: [{ id, title }] }] }
 */
async function listPathTemplates() {
  const titles = [...new Set(pathTemplates.flatMap((template) => template.courseTitles))];
  const found = await Course.find({ title: mongoose.trusted({ $in: titles }) })
    .collation({ locale: 'en', strength: 2 })
    .select('title status')
    .lean();
  const byTitle = new Map(found.map((course) => [course.title.toLowerCase(), course]));
  return {
    items: pathTemplates.map(({ courseTitles, ...template }) => {
      const matched = courseTitles.map((title) => byTitle.get(title.toLowerCase())).filter(Boolean);
      return {
        ...template,
        courseIds: matched.map((course) => idOf(course)),
        courses: matched.filter((course) => course.status === COURSE_STATUS.PUBLISHED).map((course) => ({ id: idOf(course), title: course.title })),
      };
    }),
  };
}

/** GET /users/me/learning-path: the logged-in person's own path, top to bottom. */
async function getMyPath(viewer) {
  return pathStateOf(viewer);
}

/** true when a trainee may get emails (deactivated accounts get none). */
const mayEmail = (person) => person.status === USER_STATUS.ACTIVE;

module.exports = {
  defaultPathName,
  sourceOf,
  entryForEnrollment,
  addPathEntries,
  loadPathData,
  pathOf,
  buildPathState,
  pathStateOf,
  requireCourseOpen,
  getTraineePath,
  savePathDraft,
  publishPath,
  discardPathDraft,
  listPaths,
  listPathTemplates,
  getMyPath,
  managedTrainees,
  mayEmail,
};
