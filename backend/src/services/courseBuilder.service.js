/**
 * The course builder (Phase 4): the mock's client/src/services/courseBuilderService.js
 * on MongoDB. A trainer builds and edits their own courses; an admin can open,
 * edit, publish and archive every course. Managers and trainees cannot use it
 * (the routes answer 403); another trainer's course answers 404.
 *
 * Drafts and publishing (the mock's rules):
 * - Trainees read only the live Course, Module and Activity documents.
 * - Every builder change goes to the course's CourseDraft. The first change makes
 *   the draft from the live course. Trainees never see the draft.
 * - "Publish" copies the draft to the live documents in ONE transaction and deletes
 *   the draft. A draft course becomes published.
 * - "Discard changes" deletes the draft; the live course stays as it was.
 *
 * Rules that keep learner progress and history correct:
 * - The activities are numbered 1..n in module order (courseView.renumber).
 * - A completed activity cannot be removed (409 ACTIVITY_IN_USE), nor its module (409 MODULE_IN_USE).
 * - The type of an activity cannot change.
 * - A course somebody has cannot go back to draft or be deleted; archive it instead.
 * - Two courses cannot have the same title (409 COURSE_EXISTS), drafts included.
 *
 * The final assessment: every course ends with a fixed "Final assessment" module
 * (isFinal). It cannot be moved, deleted or duplicated, its title stays, and it
 * holds one final quiz, then one final assignment. A course is published only
 * with both.
 *
 * Every change answers with the builder course (courseView.toBuilderCourse, draft version).
 */

const { courseVersionOf } = require('../models/courseVersion');
const mongoose = require('mongoose');
const { Course, CourseDraft, Module, Activity } = require('../models');
const { ROLES, COURSE_STATUS, COURSE_CATEGORY_LABELS, COURSE_LEVEL_LABELS, ACTIVITY_TYPES, MATERIAL_KINDS, QUESTION_KINDS, LIMITS } = require('../models/enums');
const { ApiError } = require('../utils/ApiError');
const { recordAudit } = require('./audit.service');
const { nameRef, iso } = require('./presenters');
const { escapeRegex } = require('./user.service');
const files = require('./courseFiles.service');
const usage = require('./courseUsage.service');
const progress = require('./progress.service');
const view$ = require('./courseView');

const FILE_KINDS = [MATERIAL_KINDS.PDF, MATERIAL_KINDS.VIDEO, MATERIAL_KINDS.SLIDES, MATERIAL_KINDS.FILE];
const LINK_KINDS = [MATERIAL_KINDS.LINK, MATERIAL_KINDS.VIDEO_LINK];
const TITLE_COLLATION = { locale: 'en', strength: 2 }; // case ignored: "Git Basics" = "git basics"

// ---------- Errors ----------

const notFound = (code, message) => new ApiError({ status: 404, code, message });
const courseNotFound = () => notFound('COURSE_NOT_FOUND', 'This course does not exist, or it is not yours to edit.');
const moduleNotFound = () => notFound('MODULE_NOT_FOUND', 'This module does not exist.');
const activityNotFound = () => notFound('ACTIVITY_NOT_FOUND', 'This lesson or assessment does not exist.');
const materialNotFound = () => notFound('MATERIAL_NOT_FOUND', 'This material does not exist.');
const invalid = (field, message) => new ApiError({ status: 422, code: 'VALIDATION_ERROR', message, field });
const finalRule = (message, field = null) => new ApiError({ status: 422, code: 'FINAL_ASSESSMENT_RULE', message, field });
const noChanges = () => new ApiError({ status: 409, code: 'NO_CHANGES', message: 'There are no unpublished changes.' });
const draftChanged = () =>
  new ApiError({ status: 409, code: 'DRAFT_CHANGED', message: 'Someone else changed this course at the same moment. Reload the page and try again.' });
const courseExists = (title) =>
  new ApiError({ status: 409, code: 'COURSE_EXISTS', message: `A course called “${title}” already exists. Open it, or use another title.`, field: 'title' });

// ---------- Small helpers ----------

/** The non-empty lines of a text, trimmed (objectives, key points, checklist: one per line). */
const linesOf = (text) =>
  String(text ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

/** The paragraphs of a text: a blank line starts a new one. */
const paragraphsOf = (text) =>
  String(text ?? '')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

/** The tags of a comma-separated text: trimmed, no empty ones, no repeats (case ignored). The frontend's tagsOf(). */
function tagsOf(text) {
  const seen = new Set();
  return String(text ?? '')
    .split(',')
    .map((tag) => tag.trim().replace(/\s+/g, ' '))
    .filter((tag) => tag && !seen.has(tag.toLowerCase()) && seen.add(tag.toLowerCase()));
}

/** The course details of the checked form values (lists from their text). */
const courseDetailsOf = (values) => ({
  title: values.title,
  description: values.description,
  categoryId: values.categoryId,
  level: values.level,
  durationMinutes: values.durationMinutes,
  objectives: linesOf(values.objectives),
  prerequisites: values.prerequisites,
  tags: tagsOf(values.tags),
  certificateValidMonths: values.certificateValidMonths,
});

// ---------- Access and loading ----------

/** The course the user may manage: an admin any, a trainer their own. 404 otherwise (the routes already refused other roles). */
async function requireManagedCourse(user, courseId) {
  const course = mongoose.isValidObjectId(courseId) ? await Course.findById(courseId) : null;
  if (!course || (user.role !== ROLES.ADMIN && String(course.trainerId) !== String(user._id))) throw courseNotFound();
  return course;
}

const requireModule = (view, moduleId) => view.modules.find((module) => module.id === moduleId) ?? throwError(moduleNotFound());
const requireActivity = (view, activityId) => view.activities.find((activity) => activity.id === activityId) ?? throwError(activityNotFound());
const requireMaterial = (activity, materialId) => activity.materials?.find((material) => material.id === materialId) ?? throwError(materialNotFound());
function throwError(error) {
  throw error;
}

/**
 * Runs one builder change on the course's draft and saves it.
 *   change(view, context) changes the view in place (or throws; then nothing is saved).
 * The first change makes the draft from the live course. The save checks that nobody
 * saved the draft in between (409 DRAFT_CHANGED), so two editors never overwrite each other.
 * Returns { course, draft, result } (result: what change() returned).
 */
async function changeDraft(user, courseId, change) {
  const course = await requireManagedCourse(user, courseId);
  let draft = await CourseDraft.findOne({ courseId: course._id });
  const isNew = !draft;
  const view = draft ? view$.draftViewOf(draft) : await view$.liveViewOf(course);
  const result = await change(view, { course, isNew });
  view$.renumber(view);
  if (isNew) draft = new CourseDraft({ courseId: course._id });
  view$.writeDraft(draft, view, user);
  try {
    await draft.save();
  } catch (error) {
    // Another request saved first: a newer version (VersionError) or the first draft (unique index).
    if (error.name === 'VersionError' || error.code === 11000) throw draftChanged();
    throw error;
  }
  return { course, draft, result };
}

/** The builder answer after a change. */
async function answer(user, { course, draft }, extra = {}) {
  return { ...(await view$.toBuilderCourse(user, course, { draftDoc: draft })), ...extra };
}

/** 409 when another course already has this title, live or in its draft (case ignored). */
async function requireUniqueTitle(title, exceptId = null) {
  const notThis = exceptId ? { _id: mongoose.trusted({ $ne: exceptId }) } : {};
  const twin = await Course.findOne({ title, ...notThis }).collation(TITLE_COLLATION).select('title');
  if (twin) throw courseExists(twin.title);
  const draftFilter = { 'course.title': title };
  if (exceptId) draftFilter.courseId = mongoose.trusted({ $ne: exceptId });
  const draftTwin = await CourseDraft.findOne(draftFilter).collation(TITLE_COLLATION).select('courseId');
  if (draftTwin) throw courseExists((await Course.findById(draftTwin.courseId).select('title'))?.title ?? title);
}

/** true when a title is free (no live course and no draft has it). */
async function isTitleFree(title) {
  const [course, draft] = await Promise.all([
    Course.exists({ title }).collation(TITLE_COLLATION),
    CourseDraft.exists({ 'course.title': title }).collation(TITLE_COLLATION),
  ]);
  return !course && !draft;
}

/** A free title for a copy: "Copy of X", or "Copy of X (2)" and so on. */
async function freeCopyTitle(title) {
  let candidate = `Copy of ${title}`.slice(0, 120);
  for (let number = 2; !(await isTitleFree(candidate)); number += 1) candidate = `${`Copy of ${title}`.slice(0, 112)} (${number})`;
  return candidate;
}

/** Saves a course; the unique title index turns a same-moment duplicate into 409 COURSE_EXISTS. */
async function saveCourse(course) {
  try {
    await course.save();
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.title) throw courseExists(course.title);
    throw error;
  }
}

// ---------- Activity fields and rules ----------

/** The type-specific fields of an activity from the checked form values (the mock's activityFieldsOf()). */
function activityFieldsOf(values) {
  const fields = { title: values.title, minutes: values.minutes, description: values.description };
  if ('instructions' in values) fields.instructions = values.instructions;
  if ('intro' in values) fields.intro = values.intro;
  if ('videoUrl' in values) fields.videoUrl = values.videoUrl;
  if ('maxAttempts' in values) fields.maxAttempts = values.maxAttempts;
  if ('retakeAllowed' in values) fields.retakeAllowed = values.retakeAllowed;
  if (values.type === ACTIVITY_TYPES.LESSON) fields.content = paragraphsOf(values.content);
  if (values.type === ACTIVITY_TYPES.VIDEO) {
    // A video lesson has an uploaded file OR a link; a link has no file.
    fields.videoFileId = values.videoUrl ? null : values.videoFileId;
    fields.durationSeconds = values.durationSeconds;
    fields.keyPoints = linesOf(values.keyPoints);
  }
  if (values.type === ACTIVITY_TYPES.QUIZ) {
    fields.passPercent = values.passPercent;
    fields.questions = values.questions.map((question, index) => ({
      // Stable ids q1, q2 ... in order (the trainee's answers use them).
      id: `q${index + 1}`,
      kind: question.kind,
      text: question.text,
      options:
        question.kind === QUESTION_KINDS.MULTIPLE_CHOICE ? question.options.filter(Boolean) : question.kind === QUESTION_KINDS.TRUE_FALSE ? ['True', 'False'] : [],
      // Short answers have no key: the trainer marks them.
      answerIndex: question.kind === QUESTION_KINDS.SHORT_ANSWER ? null : question.answerIndex,
      guidance: question.guidance,
    }));
  }
  if (values.type === ACTIVITY_TYPES.ASSIGNMENT || values.type === ACTIVITY_TYPES.PRACTICAL) {
    fields.prompt = values.prompt;
    fields.checklist = linesOf(values.checklist);
    fields.marks = values.marks;
    fields.passPercent = values.passPercent;
    fields.dueInDays = values.dueInDays;
    fields.formats = values.formats;
  }
  return fields;
}

/** 422 unless the video file is one this user uploaded (any for an admin), or one this course already uses. */
const requireVideoFile = (user, fileId, courseId) =>
  files.requireUsableFile(user, fileId, MATERIAL_KINDS.VIDEO, { field: 'videoFileId', message: 'Upload the video again.', courseId });

/**
 * A video lesson needs an uploaded video or a link, unless it is one of the demo
 * slide videos (key points, no file). An uploaded file also needs its length.
 */
function requireVideoSource(values, existing) {
  if (values.type !== ACTIVITY_TYPES.VIDEO || values.videoUrl) return;
  if (values.videoFileId) {
    if (!values.durationSeconds) throw invalid('durationSeconds', 'Enter the video length in seconds.');
    return;
  }
  const isDemoSlides = existing && !existing.videoFileId && !existing.videoUrl && existing.keyPoints?.length > 0;
  if (!isDemoSlides) throw invalid('videoFileId', 'Upload the video file or enter a video link.');
}

/** The final module may get this new item: a quiz or an assignment, one of each. */
function requireFinalSlot(view, module, type) {
  if (!module.isFinal) return;
  if (!view$.FINAL_TYPES.includes(type)) throw finalRule('The final assessment holds only a final quiz and a final assignment.', 'type');
  if (view$.activitiesOfModule(view, module.id).some((activity) => activity.type === type)) {
    throw new ApiError({
      status: 409,
      code: 'FINAL_SLOT_TAKEN',
      message: type === ACTIVITY_TYPES.QUIZ ? 'This course already has a final quiz. Edit it instead.' : 'This course already has a final assignment. Edit it instead.',
    });
  }
}

/** The ids of live activities that trainees completed, among these. */
async function completedLiveIds(course, activityIds) {
  if (activityIds.length === 0) return new Set();
  const live = await Activity.find({ courseId: course._id, _id: mongoose.trusted({ $in: activityIds }) }).select('_id').lean();
  const counts = await usage.completionCounts(live.map((row) => String(row._id)));
  return new Set([...counts].filter(([, count]) => count > 0).map(([id]) => id));
}

/** A copy of an activity with new ids for it and its materials, and copies of its files. */
async function copyActivity(activity, user, moduleId) {
  const copy = view$.plain(activity);
  copy.id = view$.newId();
  copy.moduleId = moduleId;
  if (copy.videoFileId) copy.videoFileId = await files.copyFile(copy.videoFileId, user);
  for (const material of copy.materials ?? []) {
    material.id = view$.newId();
    if (material.fileId) material.fileId = await files.copyFile(material.fileId, user);
  }
  return copy;
}

/** 422 unless a material has its content: a file, a full link or a note (materialSchema's superRefine). */
function checkMaterialContent(kind, values) {
  if (LINK_KINDS.includes(kind) && !/^https?:\/\/\S+\.\S+/.test(values.url)) throw invalid('url', 'Enter a full link that starts with https://.');
  if (kind === MATERIAL_KINDS.NOTE && values.text.length < 5) throw invalid('text', 'Write the note (5 characters or more).');
}

// ---------------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------------

/**
 * GET /manage/courses?search=&status=&categoryId=&assigned=with|without&sort=updated|title|assigned
 * Trainer: their own courses. Admin: every course.
 * 200: { items: [course], summary: { total, draft, published, archived, withChanges }, categories: [{ id, label }] }
 */
async function listManagedCourses(user, { search = '', status = '', categoryId = '', assigned = '', sort = 'updated' } = {}) {
  const courses = await Course.find(user.role === ROLES.ADMIN ? {} : { trainerId: user._id }).lean();
  const ids = courses.map((course) => course._id);
  const [drafts, moduleCounts, activityCounts, assignments, trainers] = await Promise.all([
    CourseDraft.find({ courseId: mongoose.trusted({ $in: ids }) }).lean(),
    Module.aggregate([{ $match: { courseId: { $in: ids }, isFinal: false } }, { $group: { _id: '$courseId', count: { $sum: 1 } } }]),
    // Counts only: this pipeline never outputs activity fields (so no quiz answers).
    Activity.aggregate([
      { $match: { courseId: { $in: ids } } },
      { $group: { _id: { courseId: '$courseId', assessment: { $in: ['$type', ['quiz', 'assignment', 'practical']] } }, count: { $sum: 1 } } },
    ]),
    usage.assignmentNumbersByCourse(ids),
    mongoose.model('User').find({ _id: mongoose.trusted({ $in: [...new Set(courses.map((course) => String(course.trainerId)))] }) }).select('name').lean(),
  ]);
  const draftOf = new Map(drafts.map((draft) => [String(draft.courseId), draft]));
  const liveCount = (rows, courseId, assessment) =>
    rows.find((row) => String(row._id.courseId ?? row._id) === courseId && (assessment === undefined || row._id.assessment === assessment))?.count ?? 0;

  const mine = courses.map((course) => {
    const id = String(course._id);
    const draft = draftOf.get(id);
    const details = draft ? draft.course : course;
    const counts = draft
      ? view$.countsOf(view$.draftViewOf(draft))
      : { moduleCount: liveCount(moduleCounts, id), lessonCount: liveCount(activityCounts, id, false), assessmentCount: liveCount(activityCounts, id, true) };
    const numbers = assignments.get(id);
    const updatedAt = draft && draft.updatedAt > course.updatedAt ? draft.updatedAt : course.updatedAt;
    return {
      id,
      title: details.title,
      status: course.status,
      level: details.level,
      levelLabel: COURSE_LEVEL_LABELS[details.level] ?? null,
      categoryId: details.categoryId,
      categoryLabel: COURSE_CATEGORY_LABELS[details.categoryId] ?? details.categoryId,
      tags: details.tags ?? [],
      ...counts,
      assignedCount: numbers.total,
      completedCount: numbers.completed,
      trainer: nameRef(trainers.find((person) => String(person._id) === String(course.trainerId))),
      hasUnpublishedChanges: Boolean(draft),
      updatedAt: iso(updatedAt),
      publishedAt: iso(course.publishedAt),
    };
  });

  const words = search.trim().toLowerCase();
  const sorters = {
    updated: (a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''),
    title: (a, b) => a.title.localeCompare(b.title),
    assigned: (a, b) => b.assignedCount - a.assignedCount || a.title.localeCompare(b.title),
  };
  const items = mine
    .filter((course) => !status || course.status === status)
    .filter((course) => !categoryId || course.categoryId === categoryId)
    .filter((course) => !assigned || (assigned === 'with' ? course.assignedCount > 0 : course.assignedCount === 0))
    // The search matches the title and the tags (escapeRegex: typed characters are plain text).
    .filter((course) => !words || new RegExp(escapeRegex(words), 'i').test(`${course.title} ${course.tags.join(' ')}`))
    .sort(sorters[sort] ?? sorters.updated);
  const count = (value) => mine.filter((course) => course.status === value).length;
  const categories = [...new Map(mine.map((course) => [course.categoryId, { id: course.categoryId, label: course.categoryLabel }])).values()].sort((a, b) =>
    a.label.localeCompare(b.label),
  );
  return {
    items,
    summary: {
      total: mine.length,
      draft: count(COURSE_STATUS.DRAFT),
      published: count(COURSE_STATUS.PUBLISHED),
      archived: count(COURSE_STATUS.ARCHIVED),
      withChanges: mine.filter((course) => course.hasUnpublishedChanges && course.status !== COURSE_STATUS.DRAFT).length,
    },
    categories,
  };
}

/** GET /manage/courses/:id?version=draft|live → the builder course */
async function getCourseForEdit(user, courseId, { version = 'draft' } = {}) {
  return view$.toBuilderCourse(user, await requireManagedCourse(user, courseId), { version });
}

/**
 * POST /manage/courses  Body: course details → 201 the builder course
 * The creator owns the course (trainerId), as in the mock. It starts as a draft
 * with its empty "Final assessment" module.
 */
async function createCourse(user, values, { ctx }) {
  await requireUniqueTitle(values.title);
  const course = new Course({ ...courseDetailsOf(values), trainerId: user._id, createdById: user._id, status: COURSE_STATUS.DRAFT, lessonCount: 0 });
  await mongoose.connection.transaction(async () => {
    await saveCourse(course);
    await Module.create({ courseId: course._id, order: 1, title: view$.FINAL_MODULE_TITLE, description: view$.FINAL_MODULE_DESCRIPTION, isFinal: true });
  });
  await recordAudit({ actor: user, action: 'course.create', target: { type: 'course', id: course._id }, changes: { title: course.title }, ctx });
  return view$.toBuilderCourse(user, course, { draftDoc: null });
}

/**
 * POST /manage/courses/:id/duplicate → 201 the builder course of the copy
 * A new draft course with a copy of the latest version (unpublished changes
 * included), with new ids and copies of its files. No trainees, no history.
 * A trainer owns the copy; an admin's copy stays with the original trainer.
 */
async function duplicateCourse(user, courseId, { ctx }) {
  const source = await requireManagedCourse(user, courseId);
  const sourceDraft = await CourseDraft.findOne({ courseId: source._id });
  const view = sourceDraft ? view$.draftViewOf(sourceDraft) : await view$.liveViewOf(source);
  const title = await freeCopyTitle(view.course.title);
  const thumbnailFileId = view.course.thumbnailFileId ? await files.copyFile(view.course.thumbnailFileId, user) : null;

  const course = new Course({
    ...view.course,
    title,
    thumbnailFileId,
    trainerId: user.role === ROLES.TRAINER ? user._id : source.trainerId,
    createdById: user._id,
    status: COURSE_STATUS.DRAFT,
    lessonCount: 0,
  });
  // New ids for every module; the final module of the copy is a live row, so live and draft agree.
  const finalModule = view$.finalModuleOf(view);
  const finalId = view$.newId();
  const moduleIds = new Map(view.modules.map((module) => [module.id, module === finalModule ? finalId : view$.newId()]));
  const activities = [];
  for (const activity of view.activities) activities.push(await copyActivity(activity, user, moduleIds.get(activity.moduleId)));
  const copyView = { course: { ...view.course, title, thumbnailFileId }, modules: view.modules.map((module) => ({ ...module, id: moduleIds.get(module.id) })), activities };
  view$.renumber(copyView);

  const draft = new CourseDraft({ courseId: course._id });
  view$.writeDraft(draft, copyView, user);
  await mongoose.connection.transaction(async () => {
    await saveCourse(course);
    await Module.create({ _id: finalId, courseId: course._id, order: 1, title: view$.FINAL_MODULE_TITLE, description: finalModule.description, isFinal: true });
    await draft.save();
  });
  await recordAudit({ actor: user, action: 'course.duplicate', target: { type: 'course', id: course._id }, changes: { from: String(source._id), title }, ctx });
  return view$.toBuilderCourse(user, course, { draftDoc: draft });
}

/** PATCH /manage/courses/:id  Body: course details (saved in the draft) → the builder course */
async function updateCourse(user, courseId, values) {
  const course = await requireManagedCourse(user, courseId);
  await requireUniqueTitle(values.title, course._id);
  const changed = await changeDraft(user, courseId, (view) => {
    Object.assign(view.course, courseDetailsOf(values));
  });
  return answer(user, changed);
}

/**
 * PUT /manage/courses/:id/thumbnail  Body: { fileId } (an uploaded "thumbnail" file) or { fileId: null } to remove it
 * Saved in the draft. The old picture goes only when nothing else uses it (the live course may still show it).
 * 200: the builder course   422: not a usable picture
 */
async function setCourseThumbnail(user, courseId, fileId) {
  await requireManagedCourse(user, courseId);
  await files.requireUsableFile(user, fileId, 'thumbnail', { field: 'fileId', message: 'Upload the picture again.', courseId });
  let old = null;
  const changed = await changeDraft(user, courseId, (view) => {
    old = view.course.thumbnailFileId ?? null;
    view.course.thumbnailFileId = fileId ?? null;
  });
  if (old && old !== fileId) await files.releaseFiles([old]);
  return answer(user, changed);
}

/**
 * POST /manage/courses/:id/publish
 * Copies the draft to the live course in ONE transaction (trainees see it at once)
 * and deletes the draft. A draft course becomes published; an archived course
 * stays archived (its content updates). The live rows keep the draft's ids, so
 * trainees' progress stays attached.
 * 409 NO_CHANGES, ACTIVITY_IN_USE, COURSE_EXISTS, DRAFT_CHANGED   422 COURSE_NOT_READY
 */
async function publishCourse(user, courseId, { ctx }) {
  const course = await requireManagedCourse(user, courseId);
  const draft = await CourseDraft.findOne({ courseId: course._id });
  if (!draft && course.status !== COURSE_STATUS.DRAFT) throw noChanges();
  const live = await view$.liveViewOf(course);
  const view = draft ? view$.draftViewOf(draft) : live;
  view$.renumber(view);

  const problems = view$.publishProblemsOf(view);
  if (problems.length > 0) throw new ApiError({ status: 422, code: 'COURSE_NOT_READY', message: `Not ready to publish: ${problems[0]}` });
  // Completed work must not disappear (the draft checks this too; the live data may have changed since).
  const keptIds = new Set(view.activities.map((activity) => activity.id));
  const removed = live.activities.filter((activity) => !keptIds.has(activity.id));
  const lostIds = await completedLiveIds(course, removed.map((activity) => activity.id));
  const lost = removed.find((activity) => lostIds.has(activity.id));
  if (lost) {
    throw new ApiError({ status: 409, code: 'ACTIVITY_IN_USE', message: `Trainees completed “${lost.title}”, so it cannot be removed. Put it back, or discard the changes.` });
  }
  await requireUniqueTitle(view.course.title, course._id);

  const now = new Date();
  try {
    await mongoose.connection.transaction(async () => {
      // 1. The course details.
      course.set(view.course);
      // 2. Modules and activities: the draft rows replace the live rows (the same ids).
      await Module.deleteMany({ courseId: course._id });
      await Module.insertMany(
        view.modules.map((module, index) => ({ _id: module.id, courseId: course._id, order: index + 1, title: module.title, description: module.description, isFinal: Boolean(module.isFinal) })),
      );
      await Activity.deleteMany({ courseId: course._id });
      for (const activity of view.activities) {
        const { id, materials = [], ...fields } = activity;
        // The model of the activity's type checks every field (the full live rules) before it saves.
        await Activity.forType(activity.type).create({ ...fields, _id: id, courseId: course._id, materials: materials.map(({ id: materialId, ...material }) => ({ ...material, _id: materialId })) });
      }
      // 3. The numbers, the status and the dates.
      course.lessonCount = view.activities.length;
      if (course.status === COURSE_STATUS.DRAFT) course.status = COURSE_STATUS.PUBLISHED;
      course.version = courseVersionOf(course) + 1; // read before publishedAt is set below
      course.publishedAt ??= now;
      course.lastPublishedAt = now;
      course.lastPublishedById = user._id;
      await saveCourse(course);
      // 4. The draft is done. Only the version we read: a change saved meanwhile undoes the whole publish.
      if (draft) {
        const { deletedCount } = await CourseDraft.deleteOne({ _id: draft._id, __v: draft.__v });
        if (deletedCount !== 1) throw draftChanged();
      }
    });
  } catch (error) {
    // A field the live models refuse (the draft allows unfinished work): show the first problem.
    if (error.name === 'ValidationError') {
      const first = Object.values(error.errors)[0];
      throw new ApiError({ status: 422, code: 'COURSE_NOT_READY', message: `Not ready to publish: ${first?.message ?? error.message}` });
    }
    throw error;
  }

  // Files the new version no longer uses, and the trainees' progress against the new version
  // (new activities open again; removed ones may complete a course, with its certificate).
  await files.releaseFiles(view$.fileIdsOf(live));
  await progress.recheckCourse(course._id);
  await recordAudit({ actor: user, action: 'course.publish', target: { type: 'course', id: course._id }, changes: { activities: view.activities.length, status: course.status }, ctx });
  return view$.toBuilderCourse(user, course, { draftDoc: null });
}

/** DELETE /manage/courses/:id/draft → the builder course (the live version)   409 NO_CHANGES */
async function discardDraft(user, courseId, { ctx }) {
  const course = await requireManagedCourse(user, courseId);
  const draft = await CourseDraft.findOneAndDelete({ courseId: course._id });
  if (!draft) throw noChanges();
  await files.releaseFiles(view$.fileIdsOf(view$.draftViewOf(draft)));
  await recordAudit({ actor: user, action: 'course.discard', target: { type: 'course', id: course._id }, ctx });
  return view$.toBuilderCourse(user, course, { draftDoc: null });
}

/**
 * POST /manage/courses/:id/status  Body: { status }
 *   archived:  published → archived (leaves the library; trainees who have it keep it)
 *   published: archived → published (restore)
 *   draft:     published → draft, only while nobody has the course
 * A draft course is published with publishCourse(). 409 COURSE_IN_USE, INVALID_STATUS_CHANGE
 */
async function setCourseStatus(user, courseId, status, { ctx }) {
  const course = await requireManagedCourse(user, courseId);
  const before = course.status;
  const invalidChange = () => new ApiError({ status: 409, code: 'INVALID_STATUS_CHANGE', message: 'This status change is not possible.' });
  if (status === COURSE_STATUS.ARCHIVED) {
    if (course.status !== COURSE_STATUS.PUBLISHED) throw invalidChange();
    course.archivedAt = new Date();
  } else if (status === COURSE_STATUS.PUBLISHED) {
    if (course.status !== COURSE_STATUS.ARCHIVED) throw invalidChange();
    course.archivedAt = null;
  } else {
    if (course.status !== COURSE_STATUS.PUBLISHED) throw invalidChange();
    const numbers = (await usage.assignmentNumbersByCourse([course._id])).get(String(course._id));
    if (numbers.total > 0) {
      throw new ApiError({ status: 409, code: 'COURSE_IN_USE', message: 'Trainees already have this course, so it stays published. Archive it to stop new assignments.' });
    }
  }
  course.status = status;
  await saveCourse(course);
  await recordAudit({ actor: user, action: 'course.status', target: { type: 'course', id: course._id }, changes: { status: { from: before, to: status } }, ctx });
  return view$.toBuilderCourse(user, course);
}

/** DELETE /manage/courses/:id (a draft course that nobody has) → { id }   409 COURSE_IN_USE */
async function deleteCourse(user, courseId, { ctx }) {
  const course = await requireManagedCourse(user, courseId);
  const numbers = (await usage.assignmentNumbersByCourse([course._id])).get(String(course._id));
  if (course.status !== COURSE_STATUS.DRAFT || numbers.total > 0) {
    throw new ApiError({ status: 409, code: 'COURSE_IN_USE', message: 'Only a draft that nobody has can be deleted. Archive this course instead.' });
  }
  const live = await view$.liveViewOf(course);
  const draft = await CourseDraft.findOne({ courseId: course._id });
  await mongoose.connection.transaction(async () => {
    await Activity.deleteMany({ courseId: course._id });
    await Module.deleteMany({ courseId: course._id });
    await CourseDraft.deleteMany({ courseId: course._id });
    await Course.deleteOne({ _id: course._id });
  });
  await files.releaseFiles([...view$.fileIdsOf(live), ...(draft ? view$.fileIdsOf(view$.draftViewOf(draft)) : [])]);
  await recordAudit({ actor: user, action: 'course.delete', target: { type: 'course', id: course._id }, changes: { title: course.title }, ctx });
  return { id: String(course._id) };
}

// ---------------------------------------------------------------------------
// Modules (every change goes to the draft)
// ---------------------------------------------------------------------------

/** POST /manage/courses/:id/modules  Body: { title, description } → 201 */
async function addModule(user, courseId, values) {
  const changed = await changeDraft(user, courseId, (view) => {
    view.modules.push({ id: view$.newId(), title: values.title, description: values.description, isFinal: false });
  });
  return answer(user, changed);
}

/** PATCH /manage/courses/:id/modules/:moduleId  Body: { title, description }. The final module keeps its title. */
async function updateModule(user, courseId, moduleId, values) {
  const changed = await changeDraft(user, courseId, (view) => {
    const module = requireModule(view, moduleId);
    module.title = module.isFinal ? view$.FINAL_MODULE_TITLE : values.title;
    module.description = values.description;
  });
  return answer(user, changed);
}

/** DELETE /manage/courses/:id/modules/:moduleId (with its items)   409 MODULE_IN_USE   422 FINAL_ASSESSMENT_RULE */
async function deleteModule(user, courseId, moduleId) {
  let released = [];
  const changed = await changeDraft(user, courseId, async (view, { course }) => {
    const module = requireModule(view, moduleId);
    if (module.isFinal) throw finalRule('The final assessment cannot be deleted. Every course ends with it.');
    const activities = view$.activitiesOfModule(view, module.id);
    const used = await completedLiveIds(course, activities.map((activity) => activity.id));
    const first = activities.find((activity) => used.has(activity.id));
    if (first) {
      throw new ApiError({
        status: 409,
        code: 'MODULE_IN_USE',
        message: `Trainees completed “${first.title}” in this module, so the module cannot be deleted. Move the other items or edit them instead.`,
      });
    }
    released = view$.fileIdsOf({ course: {}, activities });
    view.activities = view.activities.filter((activity) => activity.moduleId !== module.id);
    view.modules = view.modules.filter((candidate) => candidate.id !== module.id);
  });
  await files.releaseFiles(released);
  return answer(user, changed);
}

/** POST /manage/courses/:id/modules/:moduleId/move  Body: { direction }. The final module stays last. */
async function moveModule(user, courseId, moduleId, direction) {
  const changed = await changeDraft(user, courseId, (view) => {
    const index = view.modules.findIndex((module) => module.id === moduleId);
    if (index === -1) throw moduleNotFound();
    if (view.modules[index].isFinal) throw finalRule('The final assessment always stays at the end of the course.');
    const target = direction === 'up' ? index - 1 : index + 1;
    // Already first (or last before the final module): nothing moves.
    if (target >= 0 && target < view.modules.length && !view.modules[target].isFinal) {
      [view.modules[index], view.modules[target]] = [view.modules[target], view.modules[index]];
    }
  });
  return answer(user, changed);
}

/** POST /manage/courses/:id/modules/:moduleId/duplicate → 201. A copy right after it, with copies of its items. */
async function duplicateModule(user, courseId, moduleId) {
  const changed = await changeDraft(user, courseId, async (view) => {
    const module = requireModule(view, moduleId);
    if (module.isFinal) throw finalRule('A course has one final assessment. It cannot be duplicated.');
    const copy = { id: view$.newId(), title: `Copy of ${module.title}`.slice(0, 120), description: module.description, isFinal: false };
    view.modules.splice(view.modules.indexOf(module) + 1, 0, copy);
    for (const activity of view$.activitiesOfModule(view, module.id)) view.activities.push(await copyActivity(activity, user, copy.id));
  });
  return answer(user, changed);
}

// ---------------------------------------------------------------------------
// Lessons and assessments (activities)
// ---------------------------------------------------------------------------

/** POST /manage/courses/:id/modules/:moduleId/activities  Body: the activity form (type picks the fields) → 201 { ...course, createdId } */
async function addActivity(user, courseId, moduleId, values) {
  await requireVideoFile(user, values.videoFileId, courseId);
  requireVideoSource(values, null);
  const changed = await changeDraft(user, courseId, (view) => {
    const module = requireModule(view, moduleId);
    requireFinalSlot(view, module, values.type);
    // The last place in the module (renumber() turns it into a whole number).
    const last = view$.activitiesOfModule(view, module.id).at(-1)?.order ?? 0;
    const activity = { id: view$.newId(), moduleId: module.id, order: last + 0.5, type: values.type, materials: [], ...activityFieldsOf(values) };
    view.activities.push(activity);
    return activity.id;
  });
  return answer(user, changed, { createdId: changed.result });
}

/** PATCH /manage/courses/:id/activities/:activityId  Body: the activity form. The type cannot change. */
async function updateActivity(user, courseId, activityId, values) {
  let oldVideo = null;
  const changed = await changeDraft(user, courseId, async (view) => {
    const activity = requireActivity(view, activityId);
    if (values.type !== activity.type) throw invalid('type', 'The type cannot change. Add a new item instead.');
    requireVideoSource(values, activity);
    oldVideo = activity.videoFileId ?? null;
    if (values.type === ACTIVITY_TYPES.VIDEO && values.videoFileId !== oldVideo) await requireVideoFile(user, values.videoFileId, courseId);
    const fields = activityFieldsOf(values);
    // A demo slide video without a new file keeps its slides.
    if (values.type === ACTIVITY_TYPES.VIDEO && !values.videoFileId && fields.keyPoints.length === 0) fields.keyPoints = activity.keyPoints ?? [];
    Object.assign(activity, fields);
  });
  // A replaced video goes only when no live course and no draft uses it.
  const activity = changed.draft.activities.find((row) => row.id === activityId);
  if (oldVideo && oldVideo !== activity?.videoFileId) await files.releaseFiles([oldVideo]);
  return answer(user, changed);
}

/** DELETE /manage/courses/:id/activities/:activityId   409 ACTIVITY_IN_USE */
async function deleteActivity(user, courseId, activityId) {
  let released = [];
  const changed = await changeDraft(user, courseId, async (view, { course }) => {
    const activity = requireActivity(view, activityId);
    if ((await completedLiveIds(course, [activity.id])).size > 0) {
      throw new ApiError({ status: 409, code: 'ACTIVITY_IN_USE', message: 'Trainees already completed this item, so it cannot be deleted. Edit it instead: their results are kept.' });
    }
    released = view$.fileIdsOf({ course: {}, activities: [activity] });
    view.activities = view.activities.filter((row) => row.id !== activity.id);
  });
  await files.releaseFiles(released);
  return answer(user, changed);
}

/**
 * POST /manage/courses/:id/activities/:activityId/move  Body: { direction }
 * One place in its module; at the edge of a module it moves into the next (or previous) one.
 */
async function moveActivity(user, courseId, activityId, direction) {
  const changed = await changeDraft(user, courseId, (view) => {
    const activity = requireActivity(view, activityId);
    if (requireModule(view, activity.moduleId).isFinal) throw finalRule('The final quiz and the final assignment have a fixed place.');
    const siblings = view$.activitiesOfModule(view, activity.moduleId);
    const index = siblings.findIndex((candidate) => candidate.id === activity.id);
    const other = siblings[direction === 'up' ? index - 1 : index + 1];
    if (other) {
      [activity.order, other.order] = [other.order, activity.order];
    } else {
      const moduleIndex = view.modules.findIndex((module) => module.id === activity.moduleId);
      const target = view.modules[direction === 'up' ? moduleIndex - 1 : moduleIndex + 1];
      // Nothing moves into the final module this way.
      if (target && !target.isFinal) {
        activity.moduleId = target.id;
        activity.order = direction === 'up' ? Number.MAX_SAFE_INTEGER : -1;
      }
    }
  });
  return answer(user, changed);
}

/** POST /manage/courses/:id/activities/:activityId/module  Body: { moduleId }. To the end of another module. */
async function moveActivityToModule(user, courseId, activityId, moduleId) {
  const changed = await changeDraft(user, courseId, (view) => {
    const activity = requireActivity(view, activityId);
    const module = requireModule(view, moduleId);
    if (module.isFinal || requireModule(view, activity.moduleId).isFinal) {
      throw finalRule('Add the final quiz and the final assignment in “Final assessment”. Other items cannot move into it or out of it.', 'moduleId');
    }
    if (activity.moduleId !== module.id) {
      activity.moduleId = module.id;
      activity.order = Number.MAX_SAFE_INTEGER;
    }
  });
  return answer(user, changed);
}

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

/**
 * POST /manage/courses/:id/activities/:activityId/materials
 * Body: { kind, title, description, url, text, downloadable, fileId }
 * File kinds name an uploaded file; links need a full link; notes a text.
 * 201   409 TOO_MANY_MATERIALS   422
 */
async function addMaterial(user, courseId, activityId, values) {
  checkMaterialContent(values.kind, values);
  const isFile = FILE_KINDS.includes(values.kind);
  if (isFile) {
    if (!values.fileId) throw invalid('fileId', 'Upload the file first.');
    await files.requireUsableFile(user, values.fileId, values.kind, { field: 'fileId', message: 'Upload the file first.', courseId });
  }
  const changed = await changeDraft(user, courseId, (view) => {
    const activity = requireActivity(view, activityId);
    activity.materials ??= [];
    if (activity.materials.length >= LIMITS.MAX_MATERIALS) {
      throw new ApiError({ status: 409, code: 'TOO_MANY_MATERIALS', message: `An item can have ${LIMITS.MAX_MATERIALS} materials at most.` });
    }
    const now = new Date().toISOString();
    activity.materials.push({
      id: view$.newId(),
      kind: values.kind,
      title: values.title,
      description: values.description,
      fileId: isFile ? values.fileId : null,
      url: LINK_KINDS.includes(values.kind) ? values.url : null,
      text: values.kind === MATERIAL_KINDS.NOTE ? values.text : null,
      downloadable: isFile ? values.downloadable : false,
      addedAt: now,
      updatedAt: now,
    });
  });
  return answer(user, changed);
}

/**
 * PATCH /manage/courses/:id/activities/:activityId/materials/:materialId
 * Body: { title, description, url, text, downloadable, fileId? }. The kind stays.
 * A new file replaces the old one; the old file goes only when nothing uses it.
 */
async function updateMaterial(user, courseId, activityId, materialId, values) {
  let oldFile = null;
  let replaced = false;
  const changed = await changeDraft(user, courseId, async (view) => {
    const activity = requireActivity(view, activityId);
    const material = requireMaterial(activity, materialId);
    checkMaterialContent(material.kind, values);
    const isFile = FILE_KINDS.includes(material.kind);
    replaced = isFile && Boolean(values.fileId) && values.fileId !== material.fileId;
    if (replaced) await files.requireUsableFile(user, values.fileId, material.kind, { field: 'fileId', message: 'Upload the file first.', courseId });
    oldFile = material.fileId;
    Object.assign(material, {
      title: values.title,
      description: values.description,
      url: LINK_KINDS.includes(material.kind) ? values.url : null,
      text: material.kind === MATERIAL_KINDS.NOTE ? values.text : null,
      downloadable: isFile ? values.downloadable : false,
      updatedAt: new Date().toISOString(),
    });
    if (replaced) {
      material.fileId = values.fileId;
      material.replacedAt = material.updatedAt;
    }
  });
  if (replaced) await files.releaseFiles([oldFile]);
  return answer(user, changed);
}

/** POST /manage/courses/:id/activities/:activityId/materials/:materialId/move  Body: { direction } */
async function moveMaterial(user, courseId, activityId, materialId, direction) {
  const changed = await changeDraft(user, courseId, (view) => {
    const activity = requireActivity(view, activityId);
    const material = requireMaterial(activity, materialId);
    const index = activity.materials.indexOf(material);
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target >= 0 && target < activity.materials.length) [activity.materials[index], activity.materials[target]] = [activity.materials[target], activity.materials[index]];
  });
  return answer(user, changed);
}

/** DELETE /manage/courses/:id/activities/:activityId/materials/:materialId */
async function removeMaterial(user, courseId, activityId, materialId) {
  let fileId = null;
  const changed = await changeDraft(user, courseId, (view) => {
    const activity = requireActivity(view, activityId);
    fileId = requireMaterial(activity, materialId).fileId;
    activity.materials = activity.materials.filter((candidate) => candidate.id !== materialId);
  });
  await files.releaseFiles([fileId]);
  return answer(user, changed);
}

module.exports = {
  listManagedCourses,
  getCourseForEdit,
  createCourse,
  duplicateCourse,
  updateCourse,
  setCourseThumbnail,
  publishCourse,
  discardDraft,
  setCourseStatus,
  deleteCourse,
  addModule,
  updateModule,
  deleteModule,
  moveModule,
  duplicateModule,
  addActivity,
  updateActivity,
  deleteActivity,
  moveActivity,
  moveActivityToModule,
  addMaterial,
  updateMaterial,
  moveMaterial,
  removeMaterial,
  tagsOf,
};
