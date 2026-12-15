/**
 * The course builder's read side (Phase 4): the backend copy of the view,
 * numbering, publish checks, change list and answer shapes of the mock
 * client/src/services/courseBuilderService.js.
 *
 * A VIEW is a plain object that holds one version of a course's content:
 *   {
 *     course:     { title, description, categoryId, level, durationMinutes, objectives,
 *                   prerequisites, tags, certificateValidMonths, thumbnailFileId },
 *     modules:    [{ id, title, description, isFinal }]                (in order)
 *     activities: [{ id, moduleId, order, type, title, ..., materials: [{ id, ... }] }]
 *   }
 * Two versions exist:
 *   LIVE   what trainees see: the Course, Module and Activity documents.
 *   DRAFT  the working copy the builder edits: one CourseDraft document.
 * Every id in a view is a string (a MongoDB ObjectId in text form), and every
 * date is ISO text, so the two versions compare and save the same way. A draft
 * keeps the ids of the live rows, so publishing keeps trainees' progress.
 */

const mongoose = require('mongoose');
const { Module, Activity, CourseDraft, User } = require('../models');
const { ACTIVITY_TYPES, ASSESSMENT_TYPES, COURSE_STATUS, COURSE_CATEGORY_LABELS, COURSE_LEVEL_LABELS, QUESTION_KINDS, QUIZ_PASS_PERCENT } = require('../models/enums');
const { iso, nameRef } = require('./presenters');
const { fileInfoMap } = require('./courseFiles.service');
const { assignmentNumbersByCourse, completionCounts, submissionCounts } = require('./courseUsage.service');

const FINAL_MODULE_TITLE = 'Final assessment';
const FINAL_MODULE_DESCRIPTION = 'Pass the final quiz, then hand in the final assignment.';
// The kinds the final module holds, in their fixed order: the quiz first, then the assignment.
const FINAL_TYPES = [ACTIVITY_TYPES.QUIZ, ACTIVITY_TYPES.ASSIGNMENT];
// The labels of the course detail fields, for the list of changes.
const DETAIL_LABELS = {
  title: 'title',
  description: 'description',
  categoryId: 'category',
  level: 'level',
  durationMinutes: 'duration',
  objectives: 'objectives',
  prerequisites: 'prerequisites',
  tags: 'tags',
  certificateValidMonths: 'certificate validity',
  thumbnailFileId: 'thumbnail',
};

/** A copy with plain values only: ObjectIds become their hex text and dates ISO text. */
const plain = (value) => JSON.parse(JSON.stringify(value));

/** A new id for a module, an activity or a material. */
const newId = () => new mongoose.Types.ObjectId().toHexString();

const isAssessment = (activity) => ASSESSMENT_TYPES.includes(activity.type);

// ---------------------------------------------------------------------------
// Building views
// ---------------------------------------------------------------------------

/** The editable details of a live course. */
function detailsOf(course) {
  return plain({
    title: course.title,
    description: course.description ?? '',
    categoryId: course.categoryId,
    level: course.level ?? 'beginner',
    durationMinutes: course.durationMinutes,
    objectives: course.objectives ?? [],
    prerequisites: course.prerequisites ?? '',
    tags: course.tags ?? [],
    certificateValidMonths: course.certificateValidMonths ?? null,
    thumbnailFileId: course.thumbnailFileId ?? null,
  });
}

/** A live Activity (plain object from .lean()) as a view activity. */
function activityFromDoc(doc) {
  const { _id, courseId, moduleId, createdAt, updatedAt, __v, materials = [], ...rest } = plain(doc);
  void courseId;
  void createdAt;
  void updatedAt;
  void __v;
  return {
    id: _id,
    moduleId,
    ...rest,
    materials: materials.map(({ _id: materialId, ...material }) => ({ id: materialId, ...material })),
  };
}

/** The final assessment module of a view, or undefined. */
const finalModuleOf = (view) => view.modules.find((module) => module.isFinal);

/** Adds the empty "Final assessment" module when a view has none (every course ends with it). */
function ensureFinalModule(view) {
  if (!finalModuleOf(view)) view.modules.push({ id: newId(), title: FINAL_MODULE_TITLE, description: FINAL_MODULE_DESCRIPTION, isFinal: true });
}

/**
 * The live version of a course. The quiz answers are included ON PURPOSE: only
 * the builder (the course's trainer and admins) reads views. The answers are
 * named in select(), which is the one way past the model's hide-the-answers hook.
 */
async function liveViewOf(course) {
  const [modules, activities] = await Promise.all([
    Module.find({ courseId: course._id }).sort({ order: 1 }).lean(),
    Activity.find({ courseId: course._id }).select('+questions.answerIndex').sort({ order: 1 }).lean(),
  ]);
  const view = {
    course: detailsOf(course),
    modules: modules.map((module) => ({ id: String(module._id), title: module.title, description: module.description ?? '', isFinal: Boolean(module.isFinal) })),
    activities: activities.map(activityFromDoc),
  };
  ensureFinalModule(view);
  return view;
}

/** A CourseDraft document as a view (a copy: changing the view does not change the document). */
function draftViewOf(draft) {
  const view = {
    course: plain(draft.course ?? {}),
    modules: draft.modules.map((module) => ({ id: String(module._id), title: module.title, description: module.description ?? '', isFinal: Boolean(module.isFinal) })),
    activities: plain(draft.activities ?? []),
  };
  ensureFinalModule(view);
  return view;
}

/** Writes a view into a CourseDraft document (not saved yet). */
function writeDraft(draft, view, user) {
  draft.course = view.course;
  draft.modules = view.modules.map((module) => ({ _id: module.id, title: module.title, description: module.description, isFinal: Boolean(module.isFinal) }));
  draft.activities = view.activities;
  // Mixed fields: Mongoose cannot see changes inside them, so say they changed.
  draft.markModified('course');
  draft.markModified('activities');
  draft.updatedById = user._id;
}

/** The activities of one module of a view, in order. */
function activitiesOfModule(view, moduleId) {
  return view.activities.filter((activity) => activity.moduleId === moduleId).sort((a, b) => a.order - b.order);
}

/** Numbers the activities of a view 1..n in module order. The final module goes last, its quiz first. */
function renumber(view) {
  const finalModule = finalModuleOf(view);
  if (finalModule && view.modules.at(-1) !== finalModule) {
    view.modules.splice(view.modules.indexOf(finalModule), 1);
    view.modules.push(finalModule);
  }
  let order = 0;
  const ordered = [];
  for (const module of view.modules) {
    const items = activitiesOfModule(view, module.id);
    if (module.isFinal) items.sort((a, b) => FINAL_TYPES.indexOf(a.type) - FINAL_TYPES.indexOf(b.type));
    for (const activity of items) {
      order += 1;
      activity.order = order;
      ordered.push(activity);
    }
  }
  // Keep the array in order too (and drop activities whose module is gone).
  view.activities.splice(0, view.activities.length, ...ordered);
}

/** The file ids a view uses: the thumbnail, the uploaded videos and the material files. */
function fileIdsOf(view) {
  const ids = [view.course?.thumbnailFileId];
  for (const activity of view.activities) {
    ids.push(activity.videoFileId);
    for (const material of activity.materials ?? []) ids.push(material.fileId);
  }
  return ids.filter(Boolean).map(String);
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

/** The problems that stop a view from being published. An empty list means it is ready. */
function publishProblemsOf(view) {
  const problems = [];
  if (view.modules.filter((module) => !module.isFinal).length === 0) problems.push('Add at least one module.');
  for (const module of view.modules) {
    const activities = activitiesOfModule(view, module.id);
    if (activities.length === 0 && !module.isFinal) problems.push(`Module “${module.title}” has no lessons or assessments.`);
    for (const activity of activities) {
      if (activity.type === ACTIVITY_TYPES.VIDEO && !activity.videoFileId && !activity.videoUrl && !(activity.keyPoints?.length > 0)) {
        problems.push(`Video lesson “${activity.title}” has no video file or link.`);
      }
      if (activity.type === ACTIVITY_TYPES.QUIZ && !(activity.questions?.length > 0)) problems.push(`Quiz “${activity.title}” has no questions.`);
    }
  }
  const finalModule = finalModuleOf(view);
  const finalItems = finalModule ? activitiesOfModule(view, finalModule.id) : [];
  if (!finalItems.some((activity) => activity.type === ACTIVITY_TYPES.QUIZ)) problems.push('Add the final quiz in “Final assessment”.');
  if (!finalItems.some((activity) => activity.type === ACTIVITY_TYPES.ASSIGNMENT)) problems.push('Add the final assignment in “Final assessment”.');
  return problems;
}

/** A short list of what the draft changes, compared with the live course. */
function changesOf(live, draft) {
  const changes = [];
  const fields = Object.keys(DETAIL_LABELS).filter((key) => JSON.stringify(live.course[key] ?? null) !== JSON.stringify(draft.course[key] ?? null));
  if (fields.length > 0) changes.push(`Course details: ${fields.map((key) => DETAIL_LABELS[key]).join(', ')}`);

  const liveModules = new Map(live.modules.map((module) => [module.id, module]));
  const draftModuleIds = new Set(draft.modules.map((module) => module.id));
  for (const module of draft.modules) {
    const before = liveModules.get(module.id);
    if (!before) changes.push(`New module: ${module.title}`);
    else if (before.title !== module.title || before.description !== module.description) changes.push(`Edited module: ${module.title}`);
  }
  for (const module of live.modules) if (!draftModuleIds.has(module.id)) changes.push(`Removed module: ${module.title}`);
  const sharedModules = (list, others) => list.filter((module) => others.has(module.id)).map((module) => module.id).join();
  if (sharedModules(live.modules, draftModuleIds) !== sharedModules(draft.modules, liveModules)) changes.push('Module order changed');

  // Activities: compare everything except the position.
  const comparable = ({ order, moduleId, ...rest }) => {
    void order;
    void moduleId;
    return JSON.stringify(rest);
  };
  const liveActivities = new Map(live.activities.map((activity) => [activity.id, activity]));
  const draftActivityIds = new Set(draft.activities.map((activity) => activity.id));
  for (const activity of draft.activities) {
    const before = liveActivities.get(activity.id);
    if (!before) changes.push(`New: ${activity.title}`);
    else if (comparable(before) !== comparable(activity)) changes.push(`Edited: ${activity.title}`);
  }
  for (const activity of live.activities) if (!draftActivityIds.has(activity.id)) changes.push(`Removed: ${activity.title}`);
  const sharedOrder = (list) =>
    list
      .filter((activity) => liveActivities.has(activity.id) && draftActivityIds.has(activity.id))
      .map((activity) => `${activity.moduleId}:${activity.id}`)
      .join();
  if (sharedOrder(live.activities) !== sharedOrder(draft.activities)) changes.push('Lesson order changed');
  return changes;
}

// ---------------------------------------------------------------------------
// Answer shapes
// ---------------------------------------------------------------------------

/** One activity with everything the builder edits (answer keys included: only its trainer and admins see this). */
function toBuilderActivity(activity, { isLive, files, completions, submissions }) {
  return {
    id: activity.id,
    moduleId: activity.moduleId,
    order: activity.order,
    type: activity.type,
    title: activity.title,
    minutes: activity.minutes,
    description: activity.description ?? '',
    instructions: activity.instructions ?? '',
    intro: activity.intro ?? '',
    videoUrl: activity.videoUrl ?? '',
    content: activity.content ?? [],
    videoFile: activity.videoFileId ? (files.get(String(activity.videoFileId)) ?? null) : null,
    durationSeconds: activity.durationSeconds ?? null,
    keyPoints: activity.keyPoints ?? [],
    questions: (activity.questions ?? []).map((question) => ({ kind: QUESTION_KINDS.MULTIPLE_CHOICE, guidance: '', ...question })),
    passPercent: activity.passPercent ?? (activity.type === ACTIVITY_TYPES.QUIZ ? QUIZ_PASS_PERCENT : null),
    prompt: activity.prompt ?? '',
    checklist: activity.checklist ?? [],
    marks: activity.marks ?? null,
    dueInDays: activity.dueInDays ?? null,
    formats: activity.formats ?? null,
    maxAttempts: activity.maxAttempts ?? null,
    retakeAllowed: activity.retakeAllowed ?? true,
    materials: (activity.materials ?? []).map((material) => ({
      description: '',
      ...material,
      file: material.fileId ? (files.get(String(material.fileId)) ?? null) : null,
    })),
    isLive,
    usage: isLive ? { completedCount: completions.get(activity.id) ?? 0, submissionCount: submissions.get(activity.id) ?? 0 } : { completedCount: 0, submissionCount: 0 },
  };
}

/** The counts of a view that the list and the builder show. */
function countsOf(view) {
  return {
    moduleCount: view.modules.filter((module) => !module.isFinal).length,
    lessonCount: view.activities.filter((activity) => !isAssessment(activity)).length,
    assessmentCount: view.activities.filter(isAssessment).length,
  };
}

/**
 * The full course for the builder (the mock's toBuilderCourse()).
 * version 'draft': the draft when there is one, else the live course (what the trainer edits).
 * version 'live':  what trainees see now.
 * `draftDoc` may be passed when the caller already loaded it (null = no draft).
 */
async function toBuilderCourse(user, course, { version = 'draft', draftDoc } = {}) {
  const draft = draftDoc === undefined ? await CourseDraft.findOne({ courseId: course._id }) : draftDoc;
  const live = await liveViewOf(course);
  const draftView = draft ? draftViewOf(draft) : null;
  const view = version === 'live' || !draftView ? live : draftView;
  const liveIds = new Set(live.activities.map((activity) => activity.id));

  const [files, completions, submissions, assignmentMap, people] = await Promise.all([
    fileInfoMap(fileIdsOf(view)),
    completionCounts([...liveIds]),
    submissionCounts([...liveIds]),
    assignmentNumbersByCourse([course._id]),
    User.find({ _id: mongoose.trusted({ $in: [course.trainerId, draft?.updatedById].filter(Boolean) }) }).select('name').lean(),
  ]);
  const personRef = (id) => nameRef(people.find((person) => String(person._id) === String(id)));
  const assignments = assignmentMap.get(String(course._id));
  const hasChanges = Boolean(draft);
  const extra = { files, completions, submissions };

  return {
    version: version === 'live' || !draft ? 'live' : 'draft',
    course: {
      id: String(course._id),
      ...view.course,
      status: course.status,
      categoryLabel: COURSE_CATEGORY_LABELS[view.course.categoryId] ?? view.course.categoryId,
      levelLabel: COURSE_LEVEL_LABELS[view.course.level] ?? null,
      thumbnail: view.course.thumbnailFileId ? (files.get(String(view.course.thumbnailFileId)) ?? null) : null,
      trainer: personRef(course.trainerId),
      createdAt: iso(course.createdAt),
      updatedAt: iso(course.updatedAt),
      publishedAt: iso(course.publishedAt),
      lastPublishedAt: iso(course.lastPublishedAt ?? course.publishedAt),
      archivedAt: iso(course.archivedAt),
      ...countsOf(view),
      materialCount: view.activities.reduce((sum, activity) => sum + (activity.materials?.length ?? 0), 0),
    },
    modules: view.modules.map((module) => ({
      ...module,
      activities: activitiesOfModule(view, module.id).map((activity) => toBuilderActivity(activity, { ...extra, isLive: liveIds.has(activity.id) })),
    })),
    draft: draft
      ? { exists: true, createdAt: iso(draft.createdAt), updatedAt: iso(draft.updatedAt), updatedBy: personRef(draft.updatedById), changes: changesOf(live, draftView) }
      : { exists: false, createdAt: null, updatedAt: null, updatedBy: null, changes: [] },
    assignments,
    publishProblems: publishProblemsOf(view),
    permissions: {
      // requireManagedCourse() already proved it: only the course's trainer and admins get here.
      canEdit: true,
      canPublish: (hasChanges || course.status === COURSE_STATUS.DRAFT) && publishProblemsOf(draftView ?? live).length === 0,
      hasChanges,
      canArchive: course.status === COURSE_STATUS.PUBLISHED,
      canRestore: course.status === COURSE_STATUS.ARCHIVED,
      canUnpublish: course.status === COURSE_STATUS.PUBLISHED && assignments.total === 0,
      canDelete: course.status === COURSE_STATUS.DRAFT && assignments.total === 0,
      canDuplicate: true,
      canAssign: course.status === COURSE_STATUS.PUBLISHED,
    },
  };
}

module.exports = {
  FINAL_MODULE_TITLE,
  FINAL_MODULE_DESCRIPTION,
  FINAL_TYPES,
  plain,
  newId,
  isAssessment,
  detailsOf,
  liveViewOf,
  draftViewOf,
  writeDraft,
  finalModuleOf,
  activitiesOfModule,
  renumber,
  fileIdsOf,
  publishProblemsOf,
  changesOf,
  countsOf,
  toBuilderCourse,
};
