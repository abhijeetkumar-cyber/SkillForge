// The course statuses.
import { COURSE_STATUS } from '@/constants/courses';
// The role values.
import { ROLES } from '@/constants/roles';
// The tables.
import { courses } from '@/data/courses';
import { enrollments, saveEnrollments } from '@/data/enrollments';
import { groups } from '@/data/groups';
import { pathTemplates } from '@/data/pathTemplates';
import { submissions } from '@/data/submissions';
import { trainingPaths, saveTrainingPaths } from '@/data/trainingPaths';
import { users } from '@/data/users';
// The topic names.
import { RESOURCE_TOPIC_LABELS } from '@/constants/resources';
// wait() imitates network time.
import { wait } from '@/lib/wait';
// The path schema and the unlock modes.
import { pathSchema, UNLOCK_MODES } from '@/schemas/pathSchemas';
// The role rules.
import { canAssignCourse, findVisibleUser, isTrainee, peopleVisibleTo, requireRole } from '@/services/accessRules';
// The error every service throws.
import { ApiError } from '@/services/apiError';
// Enrollment rows (shared with enrollmentService and groupService).
import { addEnrollmentRow, endOfDayIso, enrollmentFor, startOfDayIso } from '@/services/enrollmentRows';
// The logged-in user of this "request".
import { requireRequestUser } from '@/services/mockSession';
// The public shape of an enrollment (status, progress, overdue).
import { toPublicEnrollment } from '@/services/profileService';
// Check a body with a schema, or throw 422.
import { parseBody } from '@/services/validate';

/*
 * Mock of the learning path API (Phase 2: Express + Prisma).
 *   GET    /api/learning-paths?search=            listPaths()              staff: the paths of the trainees they manage
 *   GET    /api/users/:id/learning-path           getTraineePath(id)       the published path and the draft
 *   PUT    /api/users/:id/learning-path/draft     savePathDraft(id, body)  pathSchema
 *   POST   /api/users/:id/learning-path/publish   publishPath(id)
 *   DELETE /api/users/:id/learning-path/draft     discardPathDraft(id)
 *   GET    /api/path-templates                    listPathTemplates()
 *   GET    /api/users/me/learning-path            getMyPath()              the trainee's path, top to bottom
 *
 * Every trainee has one path: the ordered list of all their courses. A course assigned in another
 * way (Add Course, a group, a mandatory rule) is added at the end. The order of the path is the order
 * the trainee works in. A course opens when the course before it is completed (the default), at once,
 * or when chosen courses are completed.
 */

const LATENCY_MS = 300;

/** The course row, or undefined. */
function courseOf(courseId) {
  return courses.find((course) => course.id === courseId);
}

/** The name of a person as { id, name }, or null. */
function personRef(userId) {
  const person = users.find((candidate) => candidate.id === userId);
  return person ? { id: person.id, name: person.name } : null;
}

/** A new entry id. */
function newEntryId() {
  return `pth_${crypto.randomUUID().slice(0, 12)}`;
}

/** The order of courses before a path existed: completed first, then due date, then assigned date. */
function legacyOrder(rows) {
  const done = rows.filter((row) => row.completedAt).sort((a, b) => a.completedAt.localeCompare(b.completedAt));
  const open = rows
    .filter((row) => !row.completedAt)
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || (a.assignedAt ?? '').localeCompare(b.assignedAt ?? '') || a.id.localeCompare(b.id));
  return [...done, ...open];
}

/** A path entry for an enrollment row. */
function entryForEnrollment(row) {
  return {
    id: newEntryId(),
    courseId: row.courseId,
    priority: row.priority ?? 'normal',
    startDate: row.startDate ?? null,
    dueDate: row.dueDate ?? null,
    instructions: row.instructions ?? '',
    unlock: UNLOCK_MODES.PREVIOUS,
    prerequisiteCourseIds: [],
    source: row.groupId ? { type: 'group', groupId: row.groupId } : { type: 'individual' },
    customized: false,
    addedAt: row.assignedAt ?? new Date().toISOString(),
  };
}

/**
 * The path row of a trainee. The first call makes it from the assigned courses (old order), so
 * nobody loses progress. Each call also adds enrolled courses that are not in the path yet.
 */
export function ensurePath(trainee) {
  let row = trainingPaths.find((candidate) => candidate.traineeId === trainee.id);
  let changed = false;
  if (!row) {
    const now = new Date().toISOString();
    row = { traineeId: trainee.id, name: `${trainee.name.split(' ')[0]}'s learning path`, description: '', goals: '', entries: [], draft: null, createdAt: now, updatedAt: now, updatedById: null, publishedAt: now };
    trainingPaths.push(row);
    changed = true;
  }
  // Enrolled courses that are missing from the path go to the end (old order).
  const missing = legacyOrder(enrollments.filter((enrollment) => enrollment.userId === trainee.id && !row.entries.some((entry) => entry.courseId === enrollment.courseId)));
  for (const enrollment of missing) {
    const entry = entryForEnrollment(enrollment);
    row.entries.push(entry);
    if (row.draft) row.draft.entries.push({ ...entry });
    changed = true;
  }
  if (changed) saveTrainingPaths();
  return row;
}

/** The courses that must be completed before this entry opens. */
function prerequisitesOf(entries, index) {
  const entry = entries[index];
  if (entry.unlock === UNLOCK_MODES.ALWAYS) return [];
  if (entry.unlock === UNLOCK_MODES.CUSTOM) return entry.prerequisiteCourseIds.filter((id) => entries.some((other) => other.courseId === id));
  return index > 0 ? [entries[index - 1].courseId] : [];
}

/**
 * The path of a trainee as the trainee follows it, top to bottom.
 * Each item: the entry, the course, the public enrollment and a state:
 *   completed | current (the first open course: "Continue learning") | open (can start) | locked (lockedBy lists the courses to finish first).
 */
export function buildPathState(person, now = new Date()) {
  const row = ensurePath(person);
  const done = new Set(enrollments.filter((enrollment) => enrollment.userId === person.id && enrollment.completedAt).map((enrollment) => enrollment.courseId));
  let currentFound = false;
  const items = row.entries
    .map((entry, index) => ({ entry, index, course: courseOf(entry.courseId), enrollment: enrollmentFor(person.id, entry.courseId) }))
    // An entry without a course or an enrollment (should not happen) is left out.
    .filter((item) => item.course && item.enrollment)
    .map((item) => {
      const prerequisites = prerequisitesOf(row.entries, item.index);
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
        entryId: item.entry.id,
        position: item.index + 1,
        state,
        lockedBy: missing.map((courseId) => ({ id: courseId, title: courseOf(courseId)?.title ?? 'A removed course' })),
        prerequisites: prerequisites.map((courseId) => ({ id: courseId, title: courseOf(courseId)?.title ?? 'A removed course' })),
        course: { id: item.course.id, title: item.course.title, description: item.course.description, categoryLabel: RESOURCE_TOPIC_LABELS[item.course.categoryId] ?? item.course.categoryId, durationMinutes: item.course.durationMinutes, trainer: personRef(item.course.trainerId) },
        enrollment: toPublicEnrollment(item.enrollment, now),
        priority: item.entry.priority,
        instructions: item.entry.instructions,
        source: item.entry.source,
        groupName: item.entry.source?.type === 'group' ? (groups.find((group) => group.id === item.entry.source.groupId)?.name ?? 'A group') : null,
      };
    });
  const current = items.find((item) => item.state === 'current') ?? null;
  return {
    name: row.name,
    description: row.description,
    goals: row.goals ? row.goals.split('\n').map((line) => line.trim()).filter(Boolean) : [],
    publishedAt: row.publishedAt,
    items,
    current,
    completedCount: items.filter((item) => item.state === 'completed').length,
    total: items.length,
  };
}

/**
 * The path lock of a trainee: a locked course cannot open (403 COURSE_LOCKED).
 * Other roles are not on a path. Courses that are not assigned pass here (NOT_ENROLLED is checked elsewhere).
 */
export function requireCourseOpen(user, courseId, now = new Date()) {
  if (!isTrainee(user)) return;
  const { items } = buildPathState(user, now);
  const item = items.find((candidate) => candidate.course.id === courseId);
  if (item?.state === 'locked') {
    const names = item.lockedBy.map((course) => `“${course.title}”`).join(' and ');
    throw new ApiError({ status: 403, code: 'COURSE_LOCKED', message: `Complete ${names} first. This course opens after that.` });
  }
}

/** The trainee whose path the viewer may see and change: 404 (not visible) or 403 (not theirs to manage). */
function requireManagedTrainee(viewer, traineeId) {
  requireRole(viewer, [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only staff manage learning paths.');
  const person = findVisibleUser(viewer, traineeId);
  if (!canAssignCourse(viewer, person)) throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'You can manage the learning path of your own trainees only.' });
  return person;
}

/** An entry with its course and the trainee's progress, for the editor. */
function toEditorEntry(trainee, entry, now) {
  const course = courseOf(entry.courseId);
  const enrollment = enrollmentFor(trainee.id, entry.courseId);
  const started = Boolean(enrollment && (enrollment.completedLessonCount > 0 || enrollment.completedAt || submissions.some((row) => row.userId === trainee.id && row.courseId === entry.courseId)));
  return {
    ...entry,
    // Dates as "YYYY-MM-DD" for the date inputs.
    startDate: entry.startDate ? toDateInput(entry.startDate) : '',
    dueDate: entry.dueDate ? toDateInput(entry.dueDate) : '',
    course: course ? { id: course.id, title: course.title, status: course.status, categoryLabel: RESOURCE_TOPIC_LABELS[course.categoryId] ?? course.categoryId, durationMinutes: course.durationMinutes } : { id: entry.courseId, title: 'A removed course', status: 'archived' },
    enrollment: enrollment ? toPublicEnrollment(enrollment, now) : null,
    // A started or completed course cannot leave the path (its history stays).
    canRemove: !started,
    groupName: entry.source?.type === 'group' ? (groups.find((group) => group.id === entry.source.groupId)?.name ?? 'A group') : null,
  };
}

/** An ISO time as "YYYY-MM-DD" in local time. */
function toDateInput(iso) {
  if (iso.length <= 10) return iso;
  const date = new Date(iso);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** The editor view of a path. */
function toEditorPath(viewer, trainee, row, now = new Date()) {
  const draft = row.draft;
  return {
    trainee: { id: trainee.id, name: trainee.name, jobTitle: trainee.jobTitle, trainer: personRef(trainee.trainerId), manager: personRef(trainee.managerId) },
    path: { name: row.name, description: row.description, goals: row.goals, publishedAt: row.publishedAt, updatedAt: row.updatedAt, updatedBy: personRef(row.updatedById) },
    entries: row.entries.map((entry) => toEditorEntry(trainee, entry, now)),
    draft: draft ? { name: draft.name, description: draft.description, goals: draft.goals, entries: draft.entries.map((entry) => toEditorEntry(trainee, entry, now)), updatedAt: draft.updatedAt } : null,
    state: buildPathState(trainee, now),
    permissions: { canEdit: canAssignCourse(viewer, trainee) },
  };
}

/** GET /api/users/:id/learning-path  200: the editor view   403 / 404 */
export async function getTraineePath(traineeId) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  const trainee = requireManagedTrainee(viewer, traineeId);
  return toEditorPath(viewer, trainee, ensurePath(trainee));
}

/**
 * PUT /api/users/:id/learning-path/draft  Body: pathSchema
 * Saves the draft. Checks: every course exists and is published (or the trainee already has it),
 * no course twice, a started course is not removed (409 ENTRY_IN_PROGRESS), prerequisites are in the path.
 * Group entries that the editor changes are marked "customized": a later group change leaves them alone.
 */
export async function savePathDraft(traineeId, input) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  const trainee = requireManagedTrainee(viewer, traineeId);
  const values = parseBody(pathSchema, input);
  const row = ensurePath(trainee);
  const seen = new Set();
  values.entries.forEach((entry, index) => {
    const course = courseOf(entry.courseId);
    const has = Boolean(enrollmentFor(trainee.id, entry.courseId));
    if (!course) throw new ApiError({ status: 404, code: 'COURSE_NOT_FOUND', message: 'A course in the path does not exist.', field: `entries.${index}.courseId` });
    if (!has && course.status !== COURSE_STATUS.PUBLISHED) throw new ApiError({ status: 409, code: 'COURSE_NOT_PUBLISHED', message: `“${course.title}” is not published, so it cannot be added.`, field: `entries.${index}.courseId` });
    if (seen.has(entry.courseId)) throw new ApiError({ status: 409, code: 'DUPLICATE_COURSE', message: `“${course.title}” is in the path twice.`, field: `entries.${index}.courseId` });
    seen.add(entry.courseId);
  });
  // A started or completed course stays in the path.
  const base = row.draft?.entries ?? row.entries;
  for (const old of row.entries) {
    if (seen.has(old.courseId)) continue;
    const editorEntry = toEditorEntry(trainee, old, new Date());
    if (!editorEntry.canRemove) throw new ApiError({ status: 409, code: 'ENTRY_IN_PROGRESS', message: `${trainee.name} has started “${editorEntry.course.title}”, so it stays in the path. Their progress is kept.` });
  }
  const entries = values.entries.map((entry) => {
    const before = base.find((candidate) => candidate.courseId === entry.courseId) ?? row.entries.find((candidate) => candidate.courseId === entry.courseId);
    const next = {
      id: before?.id ?? newEntryId(),
      courseId: entry.courseId,
      priority: entry.priority,
      startDate: entry.startDate,
      dueDate: entry.dueDate,
      instructions: entry.instructions,
      unlock: entry.unlock,
      prerequisiteCourseIds: entry.unlock === UNLOCK_MODES.CUSTOM ? entry.prerequisiteCourseIds.filter((id) => seen.has(id) && id !== entry.courseId) : [],
      source: before?.source ?? { type: 'individual' },
      customized: before?.customized ?? false,
      addedAt: before?.addedAt ?? new Date().toISOString(),
    };
    // A group entry changed by hand becomes "customized".
    if (before && next.source.type === 'group') {
      const comparable = (value) => JSON.stringify([toDateInput(value.startDate ?? ''), toDateInput(value.dueDate ?? ''), value.instructions, value.priority, value.unlock, value.prerequisiteCourseIds]);
      if (comparable(before) !== comparable(next)) next.customized = true;
    }
    return next;
  });
  row.draft = { name: values.name, description: values.description, goals: values.goals, entries, updatedAt: new Date().toISOString() };
  row.updatedAt = row.draft.updatedAt;
  row.updatedById = viewer.id;
  saveTrainingPaths();
  return toEditorPath(viewer, trainee, row);
}

/**
 * POST /api/users/:id/learning-path/publish
 * The draft becomes the path. New courses are assigned (enrollments with the dates, priority and note);
 * removed courses that were never started lose their enrollment; changed dates and notes update the enrollment.
 * 409 NO_CHANGES when there is no draft.
 */
export async function publishPath(traineeId) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  const trainee = requireManagedTrainee(viewer, traineeId);
  const row = ensurePath(trainee);
  if (!row.draft) throw new ApiError({ status: 409, code: 'NO_CHANGES', message: 'There are no unpublished changes.' });
  const now = new Date();
  const keep = new Set(row.draft.entries.map((entry) => entry.courseId));
  // Removed courses: only never-started ones are in the draft's "removed" list (savePathDraft checked).
  for (const old of row.entries) {
    if (keep.has(old.courseId)) continue;
    const index = enrollments.findIndex((enrollment) => enrollment.userId === trainee.id && enrollment.courseId === old.courseId && !enrollment.completedAt && enrollment.completedLessonCount === 0);
    if (index !== -1) enrollments.splice(index, 1);
  }
  // New and changed courses.
  for (const entry of row.draft.entries) {
    const course = courseOf(entry.courseId);
    const enrollment = enrollmentFor(trainee.id, entry.courseId);
    if (!enrollment) {
      if (course?.status !== COURSE_STATUS.PUBLISHED) throw new ApiError({ status: 409, code: 'COURSE_NOT_PUBLISHED', message: `“${course?.title ?? 'A course'}” is not published any more. Remove it from the path.` });
      addEnrollmentRow(viewer, trainee.id, course, entry, now, entry.source?.type === 'group' ? entry.source.groupId : null);
    } else if (!enrollment.completedAt) {
      enrollment.startDate = startOfDayIso(entry.startDate);
      enrollment.dueDate = endOfDayIso(entry.dueDate);
      enrollment.priority = entry.priority;
      enrollment.instructions = entry.instructions;
    }
  }
  row.name = row.draft.name;
  row.description = row.draft.description;
  row.goals = row.draft.goals;
  row.entries = row.draft.entries.map((entry) => ({ ...entry, startDate: startOfDayIso(entry.startDate), dueDate: endOfDayIso(entry.dueDate) }));
  row.draft = null;
  row.publishedAt = now.toISOString();
  row.updatedAt = row.publishedAt;
  row.updatedById = viewer.id;
  saveEnrollments();
  saveTrainingPaths();
  return toEditorPath(viewer, trainee, row, now);
}

/** DELETE /api/users/:id/learning-path/draft  200: the editor view   409 NO_CHANGES */
export async function discardPathDraft(traineeId) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  const trainee = requireManagedTrainee(viewer, traineeId);
  const row = ensurePath(trainee);
  if (!row.draft) throw new ApiError({ status: 409, code: 'NO_CHANGES', message: 'There are no unpublished changes.' });
  row.draft = null;
  saveTrainingPaths();
  return toEditorPath(viewer, trainee, row);
}

/**
 * GET /api/learning-paths?search=
 * The paths of the trainees the viewer manages (admin: every trainee).
 * 200: { items: [{ trainee, name, courseCount, completedCount, current, hasDraft, updatedAt, publishedAt }] }
 */
export async function listPaths({ search = '' } = {}) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only staff see learning paths.');
  const text = search.trim().toLowerCase();
  const items = (peopleVisibleTo(viewer) ?? [])
    .filter((person) => isTrainee(person) && canAssignCourse(viewer, person))
    .filter((person) => !text || person.name.toLowerCase().includes(text))
    .map((person) => {
      const state = buildPathState(person);
      const row = ensurePath(person);
      return {
        trainee: { id: person.id, name: person.name, jobTitle: person.jobTitle },
        name: row.name,
        courseCount: state.total,
        completedCount: state.completedCount,
        current: state.current ? { id: state.current.course.id, title: state.current.course.title } : null,
        hasDraft: Boolean(row.draft),
        updatedAt: row.updatedAt,
        publishedAt: row.publishedAt,
      };
    })
    .sort((a, b) => a.trainee.name.localeCompare(b.trainee.name));
  return { items };
}

/** GET /api/path-templates  The career tracks as path templates, with the built courses that fit. */
export async function listPathTemplates() {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only staff use path templates.');
  return {
    items: pathTemplates.map((template) => ({
      ...template,
      courses: template.courseIds.map(courseOf).filter((course) => course?.status === COURSE_STATUS.PUBLISHED).map((course) => ({ id: course.id, title: course.title })),
    })),
  };
}

/** GET /api/users/me/learning-path  The trainee's own path, top to bottom. */
export async function getMyPath() {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  return buildPathState(viewer);
}
