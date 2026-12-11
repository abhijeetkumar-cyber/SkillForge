// The course statuses, the material kinds, the file kinds and the question kinds.
import { COURSE_LEVEL_LABELS, COURSE_STATUS, FILE_MATERIAL_KINDS, MATERIAL_KINDS, QUESTION_KINDS } from '@/constants/courses';
// The activity kinds, the default quiz pass mark and the kinds that count as assessments.
import { ACTIVITY_TYPES, ASSESSMENT_TYPES, QUIZ_PASS_PERCENT } from '@/constants/learning';
// The course topic names.
import { RESOURCE_TOPIC_LABELS } from '@/constants/resources';
// The role values.
import { ROLES } from '@/constants/roles';
// The live tables the trainees read, and the drafts table the builder writes.
import { courseActivities, courseChapters, saveCourseContent } from '@/data/courseActivities';
import { courseDrafts, saveCourseDrafts } from '@/data/courseDrafts';
// The id of the final assessment chapter of a course.
import { finalChapterIdOf } from '@/data/finalAssessments';
import { courses, saveCourses } from '@/data/courses';
import { enrollments } from '@/data/enrollments';
import { submissions } from '@/data/submissions';
import { users } from '@/data/users';
// wait() imitates network time.
import { wait } from '@/lib/wait';
// The builder forms' schemas (the service checks them again), and the tag splitter.
import { activitySchema, courseDetailsSchema, materialSchema, moduleSchema, tagsOf } from '@/schemas/courseBuilderSchemas';
// The course ownership rule and the role check.
import { canManageCourse, requireRole } from '@/services/accessRules';
// The progress store: how many trainees completed an activity, and the enrollment recheck after publishing.
import { completionCountOf, syncCourseEnrollments } from '@/services/activityProgressStore';
// The error every service throws.
import { ApiError } from '@/services/apiError';
// The browser file store.
import { copyFile, deleteFile, findFile, registerFileAccess, saveFile } from '@/services/fileStorageService';
// The logged-in user of this "request", or a 401 error.
import { requireRequestUser } from '@/services/mockSession';
// Check a body with a schema, or throw 422.
import { parseBody } from '@/services/validate';

/*
 * Mock of the course builder API (Phase 2: Express + Prisma). A trainer builds and edits their own
 * courses; an admin can open, edit, publish and archive every course. Managers and trainees cannot use it.
 *
 * Drafts and publishing:
 * - Trainees read only the live tables (courses, courseChapters, courseActivities).
 * - Every builder change goes to the course's draft (a working copy in courseDrafts). The first change
 *   makes the draft from the live course. Trainees do not see the draft.
 * - "Publish" copies the draft to the live tables and removes it. A draft course becomes published.
 * - "Discard changes" removes the draft; the live course stays as it was.
 * - Files: a replaced or removed file is deleted only when no live course and no draft uses it any more.
 *
 * Rules that keep learner progress and history correct:
 * - lessonCount always equals the number of live activities (progress = done / lessonCount).
 * - The activities are numbered 1..n in module order, then in their order inside the module.
 * - An activity a trainee completed cannot be removed (409 ACTIVITY_IN_USE); its module neither (409 MODULE_IN_USE).
 *   It can be edited: earlier results and submissions are kept (a submission keeps a copy of what it answered).
 * - The type of an activity cannot change.
 * - A course somebody has cannot go back to draft or be deleted; archive it instead.
 * - Only published courses can be assigned; trainees keep archived courses they already have.
 * - Two courses cannot have the same title (409 COURSE_EXISTS).
 *
 * The final assessment: every course ends with a fixed "Final assessment" module (isFinal: true).
 * - It is always the last module. It cannot be moved, deleted or duplicated, and its title stays.
 * - It holds only one final quiz, then one final assignment (the quiz always comes first).
 * - Other items cannot move into it, and its items cannot move out.
 * - A course is published only with both: a final quiz with questions and a final assignment.
 *
 *   GET    /api/manage/courses                          listManagedCourses(filters)
 *   POST   /api/manage/courses                          createCourse(values)
 *   GET    /api/manage/courses/:id?version=draft|live   getCourseForEdit(id, { version })
 *   POST   /api/manage/courses/:id/duplicate            duplicateCourse(id)
 *   PATCH  /api/manage/courses/:id                      updateCourse(id, values)              (draft)
 *   PUT    /api/manage/courses/:id/thumbnail            setCourseThumbnail(id, file | null)   (draft)
 *   POST   /api/manage/courses/:id/publish              publishCourse(id)
 *   DELETE /api/manage/courses/:id/draft                discardDraft(id)
 *   POST   /api/manage/courses/:id/status               setCourseStatus(id, status)           (archive, restore, back to draft)
 *   DELETE /api/manage/courses/:id                      deleteCourse(id)                      (unpublished drafts nobody has)
 *   POST   /api/manage/courses/:id/modules              addModule(courseId, values)
 *   PATCH  /api/manage/modules/:id                      updateModule(courseId, moduleId, values)
 *   DELETE /api/manage/modules/:id                      deleteModule(courseId, moduleId)
 *   POST   /api/manage/modules/:id/move                 moveModule(courseId, moduleId, 'up' | 'down')
 *   POST   /api/manage/modules/:id/duplicate            duplicateModule(courseId, moduleId)
 *   POST   /api/manage/modules/:id/activities           addActivity(courseId, moduleId, values)
 *   PATCH  /api/manage/activities/:id                   updateActivity(courseId, activityId, values)
 *   DELETE /api/manage/activities/:id                   deleteActivity(courseId, activityId)
 *   POST   /api/manage/activities/:id/move              moveActivity(courseId, activityId, 'up' | 'down')
 *   POST   /api/manage/activities/:id/module            moveActivityToModule(courseId, activityId, moduleId)
 *   POST   /api/manage/activities/:id/materials         addMaterial(courseId, activityId, values)    (multipart for files)
 *   PATCH  /api/manage/materials/:id                    updateMaterial(courseId, activityId, materialId, values)  (a new file replaces the old one)
 *   POST   /api/manage/materials/:id/move               moveMaterial(courseId, activityId, materialId, 'up' | 'down')
 *   DELETE /api/manage/materials/:id                    removeMaterial(courseId, activityId, materialId)
 * Every change answers with the builder course (getCourseForEdit shape, draft version).
 */

// Fake network time, in milliseconds.
const LATENCY_MS = 250;
// The most materials one activity can have.
const MAX_MATERIALS = 20;
// The fixed title and text of the final assessment module.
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

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/** A new id with a prefix, like "crs_1a2b3c4d". */
function newId(prefix) {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

/** The non-empty lines of a text, trimmed. */
function linesOf(text) {
  return String(text ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/** The paragraphs of a text: a blank line starts a new one. */
function paragraphsOf(text) {
  return String(text ?? '')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** A title in a form that ignores case and extra spaces, to find duplicates. */
function titleKey(title) {
  return String(title).trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Remove the rows that pass the test, in place (other modules keep the same array). */
function removeWhere(rows, test) {
  for (let index = rows.length - 1; index >= 0; index -= 1) if (test(rows[index])) rows.splice(index, 1);
}

/** 404 with one message for every "not found or not yours" case. */
function notFound(code, message) {
  return new ApiError({ status: 404, code, message });
}

// ---------------------------------------------------------------------------
// Live course, draft and view
// ---------------------------------------------------------------------------

/** The editable details of a live course. */
function detailsOf(course) {
  return {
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
  };
}

/** The live content of a course as a view: { course, modules, activities } (copies, never the rows). */
function liveViewOf(course) {
  const modules = courseChapters
    .filter((chapter) => chapter.courseId === course.id)
    .sort((a, b) => a.order - b.order)
    .map((chapter) => ({ id: chapter.id, title: chapter.title, description: chapter.description ?? '', isFinal: Boolean(chapter.isFinal) }));
  const activities = courseActivities
    .filter((activity) => activity.courseId === course.id)
    .sort((a, b) => a.order - b.order)
    .map((activity) => structuredClone({ materials: [], ...activity }));
  const view = { course: structuredClone(detailsOf(course)), modules, activities };
  // A course without its final module (an older course) gets an empty one, with a fixed id.
  ensureFinalModule(view, course.id);
  return view;
}

/** The final assessment module of a view, or undefined. */
function finalModuleOf(view) {
  return view.modules.find((module) => module.isFinal);
}

/** Add the empty "Final assessment" module when a view has none. Its id is fixed, so live and draft agree. */
function ensureFinalModule(view, courseId) {
  if (finalModuleOf(view)) return;
  view.modules.push({ id: finalChapterIdOf(courseId), title: FINAL_MODULE_TITLE, description: FINAL_MODULE_DESCRIPTION, isFinal: true });
}

/** The draft of a course, or undefined. An older draft gets its final module here. */
function draftOf(courseId) {
  const draft = courseDrafts.find((row) => row.courseId === courseId);
  if (draft) ensureFinalModule(draft, courseId);
  return draft;
}

/** What the builder shows: the draft when there is one, else the live course. */
function viewOf(course) {
  return draftOf(course.id) ?? liveViewOf(course);
}

/** The draft of a course; the first change makes it from the live course. */
function ensureDraft(course, user) {
  let draft = draftOf(course.id);
  if (!draft) {
    const now = new Date().toISOString();
    draft = { courseId: course.id, ...liveViewOf(course), createdAt: now, updatedAt: now, updatedById: user.id };
    courseDrafts.push(draft);
  }
  return draft;
}

/** The activities of one module of a view, in order. */
function activitiesOfModule(view, moduleId) {
  return view.activities.filter((activity) => activity.chapterId === moduleId).sort((a, b) => a.order - b.order);
}

/** Number the activities of a view 1..n in module order. The final module goes last, its quiz first. */
function renumber(view) {
  // The final module is always the last module.
  const finalModule = finalModuleOf(view);
  if (finalModule && view.modules.at(-1) !== finalModule) {
    view.modules.splice(view.modules.indexOf(finalModule), 1);
    view.modules.push(finalModule);
  }
  let order = 0;
  const ordered = [];
  for (const module of view.modules) {
    // In the final module the quiz comes before the assignment, whatever was added first.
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

/** Save a changed draft: renumber, stamp the time and the user, save the table. */
function saveDraft(draft, user) {
  renumber(draft);
  draft.updatedAt = new Date().toISOString();
  draft.updatedById = user.id;
  saveCourseDrafts();
}

// ---------------------------------------------------------------------------
// Access
// ---------------------------------------------------------------------------

/** The course the user may manage, or an error: 403 for other roles, 404 for a course that is not theirs. */
function requireManagedCourse(user, courseId) {
  requireRole(user, [ROLES.ADMIN, ROLES.TRAINER], 'Only trainers and admins can manage courses.');
  const course = courses.find((candidate) => candidate.id === courseId);
  // Another trainer's course gives the same 404 as a missing one.
  if (!course || !canManageCourse(user, course)) throw notFound('COURSE_NOT_FOUND', 'This course does not exist, or it is not yours to edit.');
  return course;
}

/** The draft module, or 404. */
function requireModule(draft, moduleId) {
  const module = draft.modules.find((candidate) => candidate.id === moduleId);
  if (!module) throw notFound('MODULE_NOT_FOUND', 'This module does not exist.');
  return module;
}

/** The draft activity, or 404. */
function requireActivity(draft, activityId) {
  const activity = draft.activities.find((candidate) => candidate.id === activityId);
  if (!activity) throw notFound('ACTIVITY_NOT_FOUND', 'This lesson or assessment does not exist.');
  return activity;
}

/** The material of a draft activity, or 404. */
function requireMaterial(activity, materialId) {
  const material = activity.materials?.find((candidate) => candidate.id === materialId);
  if (!material) throw notFound('MATERIAL_NOT_FOUND', 'This material does not exist.');
  return material;
}

/** The enrollments of a course. */
function enrollmentsOf(courseId) {
  return enrollments.filter((row) => row.courseId === courseId);
}

/** 409 when another course already has this title (live or in its draft). No duplicate courses. */
function requireUniqueTitle(title, exceptId = null) {
  const key = titleKey(title);
  const twin = courses.find(
    (course) => course.id !== exceptId && (titleKey(course.title) === key || titleKey(draftOf(course.id)?.course.title ?? '') === key),
  );
  if (twin) {
    throw new ApiError({ status: 409, code: 'COURSE_EXISTS', message: `A course called “${twin.title}” already exists. Open it, or use another title.`, field: 'title' });
  }
}

/** A free title for a copy: "Copy of X", or "Copy of X (2)" and so on. */
function freeCopyTitle(title) {
  const taken = new Set(courses.flatMap((course) => [titleKey(course.title), titleKey(draftOf(course.id)?.course.title ?? '')]));
  let candidate = `Copy of ${title}`.slice(0, 120);
  for (let number = 2; taken.has(titleKey(candidate)); number += 1) candidate = `Copy of ${title}`.slice(0, 112) + ` (${number})`;
  return candidate;
}

// ---------------------------------------------------------------------------
// Files: which files a course uses, who may open them, and the safe clean-up
// ---------------------------------------------------------------------------

/** The file ids a view uses: the thumbnail, the uploaded videos and the material files. */
function fileIdsOf(view) {
  const ids = [view.course.thumbnailFileId];
  for (const activity of view.activities) {
    ids.push(activity.videoFileId);
    for (const material of activity.materials ?? []) ids.push(material.fileId);
  }
  return ids.filter(Boolean);
}

/** true when a live course or any draft still uses the file. */
function isFileUsed(fileId) {
  if (courses.some((course) => course.thumbnailFileId === fileId)) return true;
  if (courseActivities.some((activity) => activity.videoFileId === fileId || activity.materials?.some((material) => material.fileId === fileId))) return true;
  return courseDrafts.some((draft) => fileIdsOf(draft).includes(fileId));
}

/** Delete the files that nothing uses any more. A file trainees still see is kept until the draft is published. */
async function releaseFiles(fileIds) {
  for (const fileId of new Set(fileIds)) if (fileId && !isFileUsed(fileId)) await deleteFile(fileId);
}

// Who may open a course file: anything in a live course or in a draft.
registerFileAccess((user, fileId) => {
  // The live course that uses the file.
  const live = courses.find(
    (course) =>
      course.thumbnailFileId === fileId ||
      courseActivities.some((activity) => activity.courseId === course.id && (activity.videoFileId === fileId || activity.materials?.some((material) => material.fileId === fileId))),
  );
  if (live) {
    // Its trainer and the admins, the trainees who have it, and managers and trainers (published or archived only).
    if (canManageCourse(user, live)) return true;
    if (enrollments.some((row) => row.userId === user.id && row.courseId === live.id)) return true;
    if (live.status !== COURSE_STATUS.DRAFT && [ROLES.MANAGER, ROLES.TRAINER].includes(user.role)) return true;
  }
  // A file only in a draft: the course's trainer and the admins.
  const draft = courseDrafts.find((candidate) => fileIdsOf(candidate).includes(fileId));
  const draftCourse = draft && courses.find((course) => course.id === draft.courseId);
  return Boolean(draftCourse && canManageCourse(user, draftCourse));
});

/** The public fields of a stored file, or null. */
function fileInfo(fileId) {
  const file = fileId ? findFile(fileId) : null;
  return file ? { id: file.id, name: file.name, mimeType: file.mimeType, size: file.size, kind: file.kind, uploadedAt: file.uploadedAt } : null;
}

// ---------------------------------------------------------------------------
// Shapes the builder pages get
// ---------------------------------------------------------------------------

/** How many trainees completed an activity and handed in work for it. */
function usageOf(activityId) {
  return {
    completedCount: completionCountOf(activityId),
    submissionCount: submissions.filter((submission) => submission.activityId === activityId).length,
  };
}

/** The problems that stop a view from being published. An empty list means it is ready. */
function publishProblemsOf(view) {
  const problems = [];
  // The normal modules (the final module is checked on its own below).
  const modules = view.modules.filter((module) => !module.isFinal);
  if (modules.length === 0) problems.push('Add at least one module.');
  for (const module of view.modules) {
    const activities = activitiesOfModule(view, module.id);
    if (activities.length === 0 && !module.isFinal) problems.push(`Module “${module.title}” has no lessons or assessments.`);
    for (const activity of activities) {
      if (activity.type === ACTIVITY_TYPES.VIDEO && !activity.videoFileId && !activity.videoUrl && !(activity.keyPoints?.length > 0)) problems.push(`Video lesson “${activity.title}” has no video file or link.`);
      if (activity.type === ACTIVITY_TYPES.QUIZ && !(activity.questions?.length > 0)) problems.push(`Quiz “${activity.title}” has no questions.`);
    }
  }
  // The final assessment: one final quiz and one final assignment.
  const finalModule = finalModuleOf(view);
  const finalItems = finalModule ? activitiesOfModule(view, finalModule.id) : [];
  if (!finalItems.some((activity) => activity.type === ACTIVITY_TYPES.QUIZ)) problems.push('Add the final quiz in “Final assessment”.');
  if (!finalItems.some((activity) => activity.type === ACTIVITY_TYPES.ASSIGNMENT)) problems.push('Add the final assignment in “Final assessment”.');
  return problems;
}

/** A short list of what the draft changes, compared with the live course. Empty when there is no draft. */
function changesOf(course) {
  const draft = draftOf(course.id);
  if (!draft) return [];
  const live = liveViewOf(course);
  const changes = [];
  // Course details.
  const fields = Object.keys(DETAIL_LABELS).filter((key) => JSON.stringify(live.course[key]) !== JSON.stringify(draft.course[key]));
  if (fields.length > 0) changes.push(`Course details: ${fields.map((key) => DETAIL_LABELS[key]).join(', ')}`);
  // Modules.
  const liveModules = new Map(live.modules.map((module) => [module.id, module]));
  const draftModuleIds = new Set(draft.modules.map((module) => module.id));
  for (const module of draft.modules) {
    const before = liveModules.get(module.id);
    if (!before) changes.push(`New module: ${module.title}`);
    else if (before.title !== module.title || before.description !== module.description) changes.push(`Edited module: ${module.title}`);
  }
  for (const module of live.modules) if (!draftModuleIds.has(module.id)) changes.push(`Removed module: ${module.title}`);
  if (live.modules.filter((module) => draftModuleIds.has(module.id)).map((module) => module.id).join() !== draft.modules.filter((module) => liveModules.has(module.id)).map((module) => module.id).join()) {
    changes.push('Module order changed');
  }
  // Activities: compare everything except the position.
  const comparable = ({ order, chapterId, ...rest }) => JSON.stringify(rest);
  const liveActivities = new Map(live.activities.map((activity) => [activity.id, activity]));
  const draftActivityIds = new Set(draft.activities.map((activity) => activity.id));
  for (const activity of draft.activities) {
    const before = liveActivities.get(activity.id);
    if (!before) changes.push(`New: ${activity.title}`);
    else if (comparable(before) !== comparable(activity)) changes.push(`Edited: ${activity.title}`);
  }
  for (const activity of live.activities) if (!draftActivityIds.has(activity.id)) changes.push(`Removed: ${activity.title}`);
  const sharedOrder = (list) => list.filter((activity) => liveActivities.has(activity.id) && draftActivityIds.has(activity.id)).map((activity) => `${activity.chapterId}:${activity.id}`).join();
  if (sharedOrder(live.activities) !== sharedOrder(draft.activities)) changes.push('Lesson order changed');
  return changes;
}

/** One material as the builder shows it. */
function toBuilderMaterial(material) {
  return { description: '', ...material, file: fileInfo(material.fileId) };
}

/** One activity with everything the builder edits (answer keys included: only its trainer and admins see this). */
function toBuilderActivity(activity, isLive) {
  return {
    id: activity.id,
    moduleId: activity.chapterId,
    order: activity.order,
    type: activity.type,
    title: activity.title,
    minutes: activity.minutes,
    description: activity.description ?? '',
    instructions: activity.instructions ?? '',
    // Lesson and video: "What you will learn", and a video link (YouTube, Vimeo or another site).
    intro: activity.intro ?? '',
    videoUrl: activity.videoUrl ?? '',
    // Lesson.
    content: activity.content ?? [],
    // Video.
    videoFile: fileInfo(activity.videoFileId),
    durationSeconds: activity.durationSeconds ?? null,
    keyPoints: activity.keyPoints ?? [],
    // Quiz: older questions have no kind; they are multiple choice.
    questions: (activity.questions ?? []).map((question) => ({ kind: QUESTION_KINDS.MULTIPLE_CHOICE, guidance: '', ...question })),
    passPercent: activity.passPercent ?? (activity.type === ACTIVITY_TYPES.QUIZ ? QUIZ_PASS_PERCENT : null),
    // Assignment and practical task.
    prompt: activity.prompt ?? '',
    checklist: activity.checklist ?? [],
    marks: activity.marks ?? null,
    dueInDays: activity.dueInDays ?? null,
    formats: activity.formats ?? null,
    // Quiz, assignment and practical task: the attempt rules (null = no limit).
    maxAttempts: activity.maxAttempts ?? null,
    retakeAllowed: activity.retakeAllowed ?? true,
    materials: (activity.materials ?? []).map(toBuilderMaterial),
    // Is it in the live course? How many trainees completed it, and how many hand-ins it has.
    isLive,
    usage: isLive ? usageOf(activity.id) : { completedCount: 0, submissionCount: 0 },
  };
}

/** The trainer of a course as { id, name }, or null. */
function personRef(userId) {
  const person = users.find((candidate) => candidate.id === userId);
  return person ? { id: person.id, name: person.name } : null;
}

/** The numbers of a course's assignments. */
function assignmentNumbersOf(courseId) {
  const rows = enrollmentsOf(courseId);
  return {
    total: rows.length,
    completed: rows.filter((row) => row.completedAt).length,
    inProgress: rows.filter((row) => !row.completedAt && row.completedLessonCount > 0).length,
    notStarted: rows.filter((row) => !row.completedAt && row.completedLessonCount === 0).length,
  };
}

/** One course as the "My courses" table shows it (the trainer sees their latest version). */
function toListItem(course) {
  const view = viewOf(course);
  const draft = draftOf(course.id);
  const rows = enrollmentsOf(course.id);
  return {
    id: course.id,
    title: view.course.title,
    status: course.status,
    level: view.course.level,
    levelLabel: COURSE_LEVEL_LABELS[view.course.level] ?? null,
    categoryId: view.course.categoryId,
    categoryLabel: RESOURCE_TOPIC_LABELS[view.course.categoryId] ?? view.course.categoryId,
    tags: view.course.tags,
    moduleCount: view.modules.filter((module) => !module.isFinal).length,
    lessonCount: view.activities.filter((activity) => !ASSESSMENT_TYPES.includes(activity.type)).length,
    assessmentCount: view.activities.filter((activity) => ASSESSMENT_TYPES.includes(activity.type)).length,
    // How many trainees have it, and how many finished it.
    assignedCount: rows.length,
    completedCount: rows.filter((row) => row.completedAt).length,
    trainer: personRef(course.trainerId),
    hasUnpublishedChanges: Boolean(draft),
    // The newest change: the draft's, or the live course's.
    updatedAt: draft && draft.updatedAt > course.updatedAt ? draft.updatedAt : course.updatedAt,
    publishedAt: course.publishedAt ?? null,
  };
}

/**
 * The full course for the builder and the course page.
 * version "draft": the draft when there is one, else the live course (what the trainer edits).
 * version "live":  what trainees see now.
 */
function toBuilderCourse(user, course, version = 'draft') {
  const draft = draftOf(course.id);
  const view = version === 'live' ? liveViewOf(course) : viewOf(course);
  const liveIds = new Set(courseActivities.filter((activity) => activity.courseId === course.id).map((activity) => activity.id));
  const problems = publishProblemsOf(view);
  const assignments = assignmentNumbersOf(course.id);
  const hasChanges = Boolean(draft);
  return {
    version: version === 'live' || !draft ? 'live' : 'draft',
    course: {
      id: course.id,
      ...view.course,
      status: course.status,
      categoryLabel: RESOURCE_TOPIC_LABELS[view.course.categoryId] ?? view.course.categoryId,
      levelLabel: COURSE_LEVEL_LABELS[view.course.level] ?? null,
      thumbnail: fileInfo(view.course.thumbnailFileId),
      trainer: personRef(course.trainerId),
      createdAt: course.createdAt,
      updatedAt: course.updatedAt,
      publishedAt: course.publishedAt ?? null,
      lastPublishedAt: course.lastPublishedAt ?? course.publishedAt ?? null,
      archivedAt: course.archivedAt ?? null,
      moduleCount: view.modules.filter((module) => !module.isFinal).length,
      lessonCount: view.activities.filter((activity) => !ASSESSMENT_TYPES.includes(activity.type)).length,
      assessmentCount: view.activities.filter((activity) => ASSESSMENT_TYPES.includes(activity.type)).length,
      materialCount: view.activities.reduce((sum, activity) => sum + (activity.materials?.length ?? 0), 0),
    },
    modules: view.modules.map((module) => ({
      ...module,
      activities: activitiesOfModule(view, module.id).map((activity) => toBuilderActivity(activity, liveIds.has(activity.id))),
    })),
    // The unpublished changes: when they started, the last change, who made it and a list of them.
    draft: draft
      ? { exists: true, createdAt: draft.createdAt, updatedAt: draft.updatedAt, updatedBy: personRef(draft.updatedById), changes: changesOf(course) }
      : { exists: false, createdAt: null, updatedAt: null, updatedBy: null, changes: [] },
    assignments,
    // What still stops publishing (shown as a checklist).
    publishProblems: problems,
    permissions: {
      canEdit: canManageCourse(user, course),
      // Publish the draft (or a course that was never published) once nothing stops it.
      canPublish: (hasChanges || course.status === COURSE_STATUS.DRAFT) && publishProblemsOf(viewOf(course)).length === 0,
      hasChanges,
      canArchive: course.status === COURSE_STATUS.PUBLISHED,
      canRestore: course.status === COURSE_STATUS.ARCHIVED,
      // Back to draft, or delete: only while nobody has the course.
      canUnpublish: course.status === COURSE_STATUS.PUBLISHED && assignments.total === 0,
      canDelete: course.status === COURSE_STATUS.DRAFT && assignments.total === 0,
      canDuplicate: true,
      // Every manager of courses (trainer or admin) can assign a published course; the service checks each trainee.
      canAssign: course.status === COURSE_STATUS.PUBLISHED,
    },
  };
}

// ---------------------------------------------------------------------------
// Activity fields
// ---------------------------------------------------------------------------

/** The type-specific fields of an activity from the checked form values. */
function activityFieldsOf(values) {
  const fields = { title: values.title, minutes: values.minutes, description: values.description };
  if ('instructions' in values) fields.instructions = values.instructions;
  // Lesson and video: "What you will learn" and the video link ('' = none).
  if ('intro' in values) fields.intro = values.intro;
  if ('videoUrl' in values) fields.videoUrl = values.videoUrl;
  // Quiz, assignment and practical task: how many tries (null = no limit) and whether a retake is allowed.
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
      // Multiple choice keeps its filled options; true/false always has the same two.
      options: question.kind === QUESTION_KINDS.MULTIPLE_CHOICE ? question.options.filter(Boolean) : question.kind === QUESTION_KINDS.TRUE_FALSE ? ['True', 'False'] : [],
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

/** 422 unless the video file id is a video this user uploaded (or any video, for an admin). */
function requireVideoFile(user, fileId) {
  if (!fileId) return;
  const file = findFile(fileId);
  if (!file || file.kind !== MATERIAL_KINDS.VIDEO || (file.uploadedById !== user.id && user.role !== ROLES.ADMIN && !isFileUsed(fileId))) {
    throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Upload the video again.', field: 'videoFileId' });
  }
}

/**
 * A video lesson needs an uploaded video or a video link, unless it is one of the demo slide videos
 * (key points, no file). An uploaded file also needs its length (the trainee must watch 90% of it).
 */
function requireVideoSource(values, existing) {
  if (values.type !== ACTIVITY_TYPES.VIDEO || values.videoUrl) return;
  if (values.videoFileId) {
    if (!values.durationSeconds) throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Enter the video length in seconds.', field: 'durationSeconds' });
    return;
  }
  const isDemoSlides = existing && !existing.videoFileId && !existing.videoUrl && existing.keyPoints?.length > 0;
  if (!isDemoSlides) throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Upload the video file or enter a video link.', field: 'videoFileId' });
}

/** 422 for a change the final assessment module does not allow. */
function finalRule(message, field = null) {
  return new ApiError({ status: 422, code: 'FINAL_ASSESSMENT_RULE', message, field });
}

/** The final module may get this new item: a quiz or an assignment, one of each. */
function requireFinalSlot(view, module, type) {
  if (!module.isFinal) return;
  if (!FINAL_TYPES.includes(type)) throw finalRule('The final assessment holds only a final quiz and a final assignment.', 'type');
  if (activitiesOfModule(view, module.id).some((activity) => activity.type === type)) {
    throw new ApiError({ status: 409, code: 'FINAL_SLOT_TAKEN', message: type === ACTIVITY_TYPES.QUIZ ? 'This course already has a final quiz. Edit it instead.' : 'This course already has a final assignment. Edit it instead.' });
  }
}

/** 409 when trainees completed the activity: it stays, so their results and history stay. */
function requireNotInUse(course, activity, message) {
  const isLive = courseActivities.some((row) => row.id === activity.id && row.courseId === course.id);
  if (isLive && completionCountOf(activity.id) > 0) throw new ApiError({ status: 409, code: 'ACTIVITY_IN_USE', message });
}

/** A copy of an activity with new ids for it and its materials, and copies of its files. */
async function copyActivity(activity, user, moduleId) {
  const copy = structuredClone(activity);
  copy.id = newId('act');
  copy.chapterId = moduleId;
  if (copy.videoFileId) copy.videoFileId = (await copyFile(copy.videoFileId, user))?.id ?? null;
  for (const material of copy.materials ?? []) {
    material.id = newId('mat');
    if (material.fileId) material.fileId = (await copyFile(material.fileId, user))?.id ?? null;
  }
  return copy;
}

// ---------------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------------

/**
 * GET /api/manage/courses?search=&status=&categoryId=&assigned=with|without&sort=updated|title|assigned
 * Trainer: their own courses. Admin: every course.
 * 200: { items: [course], summary: { total, draft, published, archived, withChanges }, categories: [{ id, label }] }
 * 403: FORBIDDEN (managers, trainees)
 */
export async function listManagedCourses({ search = '', status = '', categoryId = '', assigned = '', sort = 'updated' } = {}) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(user, [ROLES.ADMIN, ROLES.TRAINER], 'Only trainers and admins can manage courses.');
  const mine = courses.filter((course) => canManageCourse(user, course)).map(toListItem);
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
    // The search matches the title and the tags.
    .filter((course) => !words || `${course.title} ${course.tags.join(' ')}`.toLowerCase().includes(words))
    .sort(sorters[sort] ?? sorters.updated);
  const count = (value) => mine.filter((course) => course.status === value).length;
  const categories = [...new Map(mine.map((course) => [course.categoryId, { id: course.categoryId, label: course.categoryLabel }])).values()].sort((a, b) => a.label.localeCompare(b.label));
  return {
    items,
    summary: {
      total: mine.length,
      draft: count(COURSE_STATUS.DRAFT),
      published: count(COURSE_STATUS.PUBLISHED),
      archived: count(COURSE_STATUS.ARCHIVED),
      // Published or archived courses with a draft (a draft course is all unpublished, so it is counted as a draft).
      withChanges: mine.filter((course) => course.hasUnpublishedChanges && course.status !== COURSE_STATUS.DRAFT).length,
    },
    categories,
  };
}

/**
 * GET /api/manage/courses/:id?version=draft|live
 * 200: { version, course, modules: [{ ..., activities: [activity with materials and usage] }], draft, assignments, publishProblems, permissions }
 * 403: FORBIDDEN   404: COURSE_NOT_FOUND
 */
export async function getCourseForEdit(courseId, { version = 'draft' } = {}) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  return toBuilderCourse(user, requireManagedCourse(user, courseId), version);
}

/**
 * POST /api/manage/courses  Body: courseDetailsSchema
 * A trainer creates a draft course that they own. Trainees never see it until it is published.
 * 201: the builder course   403: FORBIDDEN (only trainers create)   409: COURSE_EXISTS   422: VALIDATION_ERROR
 */
export async function createCourse(input) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  // A trainer or an admin creates a course; the creator owns it (trainerId).
  requireRole(user, [ROLES.ADMIN, ROLES.TRAINER], 'Only trainers and admins create courses.');
  const values = parseBody(courseDetailsSchema, input);
  requireUniqueTitle(values.title);
  const now = new Date().toISOString();
  const course = {
    id: newId('crs'),
    title: values.title,
    categoryId: values.categoryId,
    // No live activities yet.
    lessonCount: 0,
    durationMinutes: values.durationMinutes,
    trainerId: user.id,
    certificateValidMonths: values.certificateValidMonths,
    status: COURSE_STATUS.DRAFT,
    description: values.description,
    level: values.level,
    objectives: linesOf(values.objectives),
    prerequisites: values.prerequisites,
    tags: tagsOf(values.tags),
    thumbnailFileId: null,
    createdAt: now,
    updatedAt: now,
    publishedAt: null,
    lastPublishedAt: null,
    archivedAt: null,
  };
  courses.push(course);
  saveCourses();
  return toBuilderCourse(user, course);
}

/**
 * POST /api/manage/courses/:id/duplicate
 * A new draft course with a copy of everything (the latest version, unpublished changes included).
 * Its files are copied, so the two courses never share a file. No trainees, no history.
 * 201: the builder course of the copy
 */
export async function duplicateCourse(courseId) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const source = requireManagedCourse(user, courseId);
  const view = structuredClone(viewOf(source));
  const now = new Date().toISOString();
  const title = freeCopyTitle(view.course.title);
  const course = {
    id: newId('crs'),
    ...view.course,
    title,
    objectives: view.course.objectives,
    lessonCount: 0,
    // A trainer owns the copy; an admin's copy stays with the original trainer.
    trainerId: user.role === ROLES.TRAINER ? user.id : source.trainerId,
    status: COURSE_STATUS.DRAFT,
    thumbnailFileId: view.course.thumbnailFileId ? ((await copyFile(view.course.thumbnailFileId, user))?.id ?? null) : null,
    createdAt: now,
    updatedAt: now,
    publishedAt: null,
    lastPublishedAt: null,
    archivedAt: null,
  };
  courses.push(course);
  // The content goes into the copy's draft (new ids for modules, activities and materials).
  const moduleIds = new Map(view.modules.map((module) => [module.id, newId('chp')]));
  const activities = [];
  for (const activity of view.activities) activities.push(await copyActivity(activity, user, moduleIds.get(activity.chapterId)));
  courseDrafts.push({
    courseId: course.id,
    course: { ...detailsOf(course) },
    modules: view.modules.map((module) => ({ ...module, id: moduleIds.get(module.id) })),
    activities,
    createdAt: now,
    updatedAt: now,
    updatedById: user.id,
  });
  renumber(courseDrafts.at(-1));
  saveCourses();
  saveCourseDrafts();
  return toBuilderCourse(user, course);
}

/**
 * PATCH /api/manage/courses/:id  Body: courseDetailsSchema  (saved in the draft)
 * 200: the builder course   404: COURSE_NOT_FOUND   409: COURSE_EXISTS   422: VALIDATION_ERROR
 */
export async function updateCourse(courseId, input) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const values = parseBody(courseDetailsSchema, input);
  requireUniqueTitle(values.title, course.id);
  const draft = ensureDraft(course, user);
  Object.assign(draft.course, {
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
  saveDraft(draft, user);
  return toBuilderCourse(user, course);
}

/**
 * PUT /api/manage/courses/:id/thumbnail  (multipart: file) or null to remove it  (saved in the draft)
 * 200: the builder course   413/415/422: the file does not fit the thumbnail rules
 */
export async function setCourseThumbnail(courseId, file) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  // Store the new image first, so a failed upload keeps the old one.
  const stored = file ? await saveFile(file, 'thumbnail') : null;
  const draft = ensureDraft(course, user);
  const old = draft.course.thumbnailFileId;
  draft.course.thumbnailFileId = stored?.id ?? null;
  saveDraft(draft, user);
  // The old image goes only when the live course does not show it.
  await releaseFiles([old]);
  return toBuilderCourse(user, course);
}

/**
 * POST /api/manage/courses/:id/publish
 * Copies the draft to the live course (trainees see it at once) and removes the draft.
 * A draft course becomes published. An archived course stays archived (its content updates).
 * 200: the builder course
 * 409: NO_CHANGES (nothing to publish), ACTIVITY_IN_USE (the draft removes completed work), COURSE_EXISTS
 * 422: COURSE_NOT_READY (the first problem in the message)
 */
export async function publishCourse(courseId) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const draft = draftOf(course.id);
  if (!draft && course.status !== COURSE_STATUS.DRAFT) throw new ApiError({ status: 409, code: 'NO_CHANGES', message: 'There are no unpublished changes.' });
  const view = draft ?? liveViewOf(course);
  const problems = publishProblemsOf(view);
  if (problems.length > 0) throw new ApiError({ status: 422, code: 'COURSE_NOT_READY', message: `Not ready to publish: ${problems[0]}` });
  // Completed work must not disappear (the draft checks this too; the live data may have changed since).
  const keptIds = new Set(view.activities.map((activity) => activity.id));
  const lost = courseActivities.filter((activity) => activity.courseId === course.id && !keptIds.has(activity.id) && completionCountOf(activity.id) > 0);
  if (lost.length > 0) {
    throw new ApiError({ status: 409, code: 'ACTIVITY_IN_USE', message: `Trainees completed “${lost[0].title}”, so it cannot be removed. Put it back, or discard the changes.` });
  }
  requireUniqueTitle(view.course.title, course.id);
  // The files of the live version, to clean up the ones the new version no longer uses.
  const oldFiles = fileIdsOf(liveViewOf(course));
  const now = new Date().toISOString();
  // 1. The course details.
  Object.assign(course, structuredClone(view.course));
  // 2. The modules and activities: the draft rows replace the live rows (the same ids, so progress stays).
  removeWhere(courseChapters, (chapter) => chapter.courseId === course.id);
  renumber(view);
  view.modules.forEach((module, index) => courseChapters.push({ id: module.id, courseId: course.id, order: index + 1, title: module.title, description: module.description, isFinal: Boolean(module.isFinal) }));
  removeWhere(courseActivities, (activity) => activity.courseId === course.id);
  for (const activity of view.activities) courseActivities.push(structuredClone({ ...activity, courseId: course.id }));
  course.lessonCount = view.activities.length;
  // 3. The status and the dates.
  if (course.status === COURSE_STATUS.DRAFT) course.status = COURSE_STATUS.PUBLISHED;
  course.publishedAt ??= now;
  course.lastPublishedAt = now;
  course.updatedAt = now;
  // 4. The draft is done.
  removeWhere(courseDrafts, (row) => row.courseId === course.id);
  saveCourseContent();
  saveCourses();
  saveCourseDrafts();
  await releaseFiles(oldFiles);
  // 5. Recheck the trainees' enrollments (lesson counts, a course that is now complete).
  syncCourseEnrollments(course.id);
  return toBuilderCourse(user, course);
}

/**
 * DELETE /api/manage/courses/:id/draft
 * Throws the unpublished changes away. Files only the draft used are deleted.
 * 200: the builder course (the live version)   409: NO_CHANGES
 */
export async function discardDraft(courseId) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const draft = draftOf(course.id);
  if (!draft) throw new ApiError({ status: 409, code: 'NO_CHANGES', message: 'There are no unpublished changes.' });
  const draftFiles = fileIdsOf(draft);
  removeWhere(courseDrafts, (row) => row.courseId === course.id);
  saveCourseDrafts();
  await releaseFiles(draftFiles);
  return toBuilderCourse(user, course);
}

/**
 * POST /api/manage/courses/:id/status  Body: { status }
 *   archived:  published -> archived (leaves the library; trainees who have it keep it)
 *   published: archived -> published (restore)
 *   draft:     published -> draft, only while nobody has the course
 * A draft course is published with publishCourse().
 * 200: the builder course   409: COURSE_IN_USE, INVALID_STATUS_CHANGE
 */
export async function setCourseStatus(courseId, status) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const now = new Date().toISOString();
  const invalid = () => new ApiError({ status: 409, code: 'INVALID_STATUS_CHANGE', message: 'This status change is not possible.' });
  if (status === COURSE_STATUS.ARCHIVED) {
    if (course.status !== COURSE_STATUS.PUBLISHED) throw invalid();
    course.archivedAt = now;
  } else if (status === COURSE_STATUS.PUBLISHED) {
    if (course.status !== COURSE_STATUS.ARCHIVED) throw invalid();
    course.archivedAt = null;
  } else if (status === COURSE_STATUS.DRAFT) {
    if (course.status !== COURSE_STATUS.PUBLISHED) throw invalid();
    if (enrollmentsOf(course.id).length > 0) {
      throw new ApiError({ status: 409, code: 'COURSE_IN_USE', message: 'Trainees already have this course, so it stays published. Archive it to stop new assignments.' });
    }
  } else {
    throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Choose draft, published or archived.', field: 'status' });
  }
  course.status = status;
  course.updatedAt = now;
  saveCourses();
  return toBuilderCourse(user, course);
}

/**
 * DELETE /api/manage/courses/:id  (a draft course that nobody has)
 * 200: { id }   409: COURSE_IN_USE (published, archived or assigned: archive it instead)
 */
export async function deleteCourse(courseId) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  if (course.status !== COURSE_STATUS.DRAFT || enrollmentsOf(course.id).length > 0) {
    throw new ApiError({ status: 409, code: 'COURSE_IN_USE', message: 'Only a draft that nobody has can be deleted. Archive this course instead.' });
  }
  const files = [...fileIdsOf(liveViewOf(course)), ...(draftOf(course.id) ? fileIdsOf(draftOf(course.id)) : [])];
  removeWhere(courseActivities, (activity) => activity.courseId === course.id);
  removeWhere(courseChapters, (chapter) => chapter.courseId === course.id);
  removeWhere(courseDrafts, (draft) => draft.courseId === course.id);
  removeWhere(courses, (candidate) => candidate.id === course.id);
  saveCourseContent();
  saveCourses();
  saveCourseDrafts();
  await releaseFiles(files);
  return { id: courseId };
}

// ---------------------------------------------------------------------------
// Modules (all changes go to the draft)
// ---------------------------------------------------------------------------

/** POST /api/manage/courses/:id/modules  Body: moduleSchema  201: the builder course */
export async function addModule(courseId, input) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const values = parseBody(moduleSchema, input);
  const draft = ensureDraft(course, user);
  draft.modules.push({ id: newId('chp'), title: values.title, description: values.description });
  saveDraft(draft, user);
  return toBuilderCourse(user, course);
}

/** PATCH /api/manage/modules/:id  Body: moduleSchema  200: the builder course */
export async function updateModule(courseId, moduleId, input) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const values = parseBody(moduleSchema, input);
  const draft = ensureDraft(course, user);
  const module = requireModule(draft, moduleId);
  // The final module keeps its fixed title; only its description changes.
  module.title = module.isFinal ? FINAL_MODULE_TITLE : values.title;
  module.description = values.description;
  saveDraft(draft, user);
  return toBuilderCourse(user, course);
}

/**
 * DELETE /api/manage/modules/:id  (with its lessons and assessments)
 * 200: the builder course   409: MODULE_IN_USE (a trainee completed one of its items)
 */
export async function deleteModule(courseId, moduleId) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const draft = ensureDraft(course, user);
  const module = requireModule(draft, moduleId);
  if (module.isFinal) throw finalRule('The final assessment cannot be deleted. Every course ends with it.');
  const activities = activitiesOfModule(draft, module.id);
  const used = activities.find((activity) => courseActivities.some((row) => row.id === activity.id) && completionCountOf(activity.id) > 0);
  if (used) {
    throw new ApiError({ status: 409, code: 'MODULE_IN_USE', message: `Trainees completed “${used.title}” in this module, so the module cannot be deleted. Move the other items or edit them instead.` });
  }
  const files = fileIdsOf({ course: {}, activities });
  removeWhere(draft.activities, (activity) => activity.chapterId === module.id);
  removeWhere(draft.modules, (candidate) => candidate.id === module.id);
  saveDraft(draft, user);
  await releaseFiles(files);
  return toBuilderCourse(user, course);
}

/** POST /api/manage/modules/:id/move  Body: { direction: 'up' | 'down' }  200: the builder course */
export async function moveModule(courseId, moduleId, direction) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const draft = ensureDraft(course, user);
  const index = draft.modules.findIndex((module) => module.id === moduleId);
  if (index === -1) throw notFound('MODULE_NOT_FOUND', 'This module does not exist.');
  if (draft.modules[index].isFinal) throw finalRule('The final assessment always stays at the end of the course.');
  const target = direction === 'up' ? index - 1 : index + 1;
  // Already first (or last before the final module): nothing to move.
  if (target >= 0 && target < draft.modules.length && !draft.modules[target].isFinal) [draft.modules[index], draft.modules[target]] = [draft.modules[target], draft.modules[index]];
  saveDraft(draft, user);
  return toBuilderCourse(user, course);
}

/**
 * POST /api/manage/modules/:id/duplicate
 * A copy of the module right after it, with copies of its lessons, assessments and files.
 * 201: the builder course
 */
export async function duplicateModule(courseId, moduleId) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const draft = ensureDraft(course, user);
  const module = requireModule(draft, moduleId);
  if (module.isFinal) throw finalRule('A course has one final assessment. It cannot be duplicated.');
  const copy = { id: newId('chp'), title: `Copy of ${module.title}`.slice(0, 120), description: module.description };
  draft.modules.splice(draft.modules.indexOf(module) + 1, 0, copy);
  for (const activity of activitiesOfModule(draft, module.id)) draft.activities.push(await copyActivity(activity, user, copy.id));
  saveDraft(draft, user);
  return toBuilderCourse(user, course);
}

// ---------------------------------------------------------------------------
// Lessons and assessments (activities)
// ---------------------------------------------------------------------------

/**
 * POST /api/manage/modules/:id/activities  Body: activitySchema (type picks the fields)
 * 201: the builder course   422: VALIDATION_ERROR
 */
export async function addActivity(courseId, moduleId, input) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const values = parseBody(activitySchema, input);
  requireVideoFile(user, values.videoFileId);
  requireVideoSource(values, null);
  const draft = ensureDraft(course, user);
  const module = requireModule(draft, moduleId);
  // The final module takes one final quiz and one final assignment only.
  requireFinalSlot(draft, module, values.type);
  // The last place in the module (renumber() turns it into a whole number).
  const last = activitiesOfModule(draft, module.id).at(-1)?.order ?? 0;
  const activity = { id: newId('act'), courseId: course.id, chapterId: module.id, order: last + 0.5, type: values.type, materials: [], ...activityFieldsOf(values) };
  draft.activities.push(activity);
  saveDraft(draft, user);
  return { ...toBuilderCourse(user, course), createdId: activity.id };
}

/**
 * PATCH /api/manage/activities/:id  Body: activitySchema
 * The type cannot change. Results and submissions of trainees who already did it are kept.
 * 200: the builder course   422: VALIDATION_ERROR
 */
export async function updateActivity(courseId, activityId, input) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const values = parseBody(activitySchema, input);
  const draft = ensureDraft(course, user);
  const activity = requireActivity(draft, activityId);
  if (values.type !== activity.type) throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'The type cannot change. Add a new item instead.', field: 'type' });
  requireVideoSource(values, activity);
  const oldVideo = activity.videoFileId ?? null;
  if (values.type === ACTIVITY_TYPES.VIDEO && values.videoFileId !== oldVideo) requireVideoFile(user, values.videoFileId);
  // A demo slide video without a new file keeps its slides.
  if (values.type === ACTIVITY_TYPES.VIDEO && !values.videoFileId && linesOf(values.keyPoints).length === 0) values.keyPoints = activity.keyPoints.join('\n');
  Object.assign(activity, activityFieldsOf(values));
  saveDraft(draft, user);
  // A replaced video goes only when the live course no longer shows it.
  if (oldVideo && oldVideo !== activity.videoFileId) await releaseFiles([oldVideo]);
  return toBuilderCourse(user, course);
}

/**
 * DELETE /api/manage/activities/:id
 * 200: the builder course   409: ACTIVITY_IN_USE (a trainee completed it)
 */
export async function deleteActivity(courseId, activityId) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const draft = ensureDraft(course, user);
  const activity = requireActivity(draft, activityId);
  requireNotInUse(course, activity, 'Trainees already completed this item, so it cannot be deleted. Edit it instead: their results are kept.');
  const files = fileIdsOf({ course: {}, activities: [activity] });
  removeWhere(draft.activities, (row) => row.id === activity.id);
  saveDraft(draft, user);
  await releaseFiles(files);
  return toBuilderCourse(user, course);
}

/**
 * POST /api/manage/activities/:id/move  Body: { direction: 'up' | 'down' }
 * Moves one place in its module; at the edge of a module it moves into the next (or previous) module.
 * 200: the builder course
 */
export async function moveActivity(courseId, activityId, direction) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const draft = ensureDraft(course, user);
  const activity = requireActivity(draft, activityId);
  // The final items have a fixed place: the quiz, then the assignment.
  if (requireModule(draft, activity.chapterId).isFinal) throw finalRule('The final quiz and the final assignment have a fixed place.');
  const siblings = activitiesOfModule(draft, activity.chapterId);
  const index = siblings.findIndex((candidate) => candidate.id === activity.id);
  const other = siblings[direction === 'up' ? index - 1 : index + 1];
  if (other) {
    // Swap with the neighbour in the same module.
    [activity.order, other.order] = [other.order, activity.order];
  } else {
    // At the edge: the end of the module before, or the start of the module after.
    const moduleIndex = draft.modules.findIndex((module) => module.id === activity.chapterId);
    const target = draft.modules[direction === 'up' ? moduleIndex - 1 : moduleIndex + 1];
    // Nothing moves into the final module this way: it stays at the end of the last module.
    if (target && !target.isFinal) {
      activity.chapterId = target.id;
      activity.order = direction === 'up' ? Number.MAX_SAFE_INTEGER : -1;
    }
  }
  saveDraft(draft, user);
  return toBuilderCourse(user, course);
}

/**
 * POST /api/manage/activities/:id/module  Body: { moduleId }
 * Moves the item to the end of another module.
 * 200: the builder course   404: MODULE_NOT_FOUND
 */
export async function moveActivityToModule(courseId, activityId, moduleId) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const draft = ensureDraft(course, user);
  const activity = requireActivity(draft, activityId);
  const module = requireModule(draft, moduleId);
  // Items move neither into nor out of the final module.
  if (module.isFinal || requireModule(draft, activity.chapterId).isFinal) {
    throw finalRule('Add the final quiz and the final assignment in “Final assessment”. Other items cannot move into it or out of it.', 'moduleId');
  }
  if (activity.chapterId !== module.id) {
    activity.chapterId = module.id;
    activity.order = Number.MAX_SAFE_INTEGER;
  }
  saveDraft(draft, user);
  return toBuilderCourse(user, course);
}

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

/**
 * POST /api/manage/activities/:id/materials  Body: materialSchema + file (multipart) for file kinds
 * 201: the builder course   413/415/422: the file does not fit   409: TOO_MANY_MATERIALS
 */
export async function addMaterial(courseId, activityId, input) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const values = parseBody(materialSchema, input);
  const draft = ensureDraft(course, user);
  const activity = requireActivity(draft, activityId);
  activity.materials ??= [];
  if (activity.materials.length >= MAX_MATERIALS) throw new ApiError({ status: 409, code: 'TOO_MANY_MATERIALS', message: `An item can have ${MAX_MATERIALS} materials at most.` });
  const isFile = FILE_MATERIAL_KINDS.includes(values.kind);
  // File kinds store the file first (it checks the type and size).
  const stored = isFile ? await saveFile(input?.file, values.kind) : null;
  const now = new Date().toISOString();
  activity.materials.push({
    id: newId('mat'),
    kind: values.kind,
    title: values.title,
    description: values.description,
    fileId: stored?.id ?? null,
    url: values.kind === MATERIAL_KINDS.LINK || values.kind === MATERIAL_KINDS.VIDEO_LINK ? values.url : null,
    text: values.kind === MATERIAL_KINDS.NOTE ? values.text : null,
    downloadable: isFile ? values.downloadable : false,
    addedAt: now,
    updatedAt: now,
  });
  saveDraft(draft, user);
  return toBuilderCourse(user, course);
}

/**
 * PATCH /api/manage/materials/:id  Body: { title, description, url, text, downloadable, file? }
 * The kind stays. A new file replaces the old one: the material points to the new file at once, and
 * the old file is deleted only when the live course no longer uses it (after publishing).
 * 200: the builder course   413/415/422: the new file does not fit
 */
export async function updateMaterial(courseId, activityId, materialId, input) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const draft = ensureDraft(course, user);
  const activity = requireActivity(draft, activityId);
  const material = requireMaterial(activity, materialId);
  const values = parseBody(materialSchema, { ...input, kind: material.kind });
  const isFile = FILE_MATERIAL_KINDS.includes(material.kind);
  // A replacement file: store it first (a failed upload keeps the old file).
  const stored = isFile && input?.file ? await saveFile(input.file, material.kind) : null;
  const oldFile = material.fileId;
  Object.assign(material, {
    title: values.title,
    description: values.description,
    url: material.kind === MATERIAL_KINDS.LINK || material.kind === MATERIAL_KINDS.VIDEO_LINK ? values.url : null,
    text: material.kind === MATERIAL_KINDS.NOTE ? values.text : null,
    downloadable: isFile ? values.downloadable : false,
    updatedAt: new Date().toISOString(),
  });
  if (stored) {
    material.fileId = stored.id;
    material.replacedAt = material.updatedAt;
  }
  saveDraft(draft, user);
  if (stored) await releaseFiles([oldFile]);
  return toBuilderCourse(user, course);
}

/** POST /api/manage/materials/:id/move  Body: { direction: 'up' | 'down' }  200: the builder course */
export async function moveMaterial(courseId, activityId, materialId, direction) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const draft = ensureDraft(course, user);
  const activity = requireActivity(draft, activityId);
  const material = requireMaterial(activity, materialId);
  const index = activity.materials.indexOf(material);
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target >= 0 && target < activity.materials.length) [activity.materials[index], activity.materials[target]] = [activity.materials[target], activity.materials[index]];
  saveDraft(draft, user);
  return toBuilderCourse(user, course);
}

/** DELETE /api/manage/materials/:id  200: the builder course   404: MATERIAL_NOT_FOUND */
export async function removeMaterial(courseId, activityId, materialId) {
  const user = requireRequestUser();
  await wait(LATENCY_MS);
  const course = requireManagedCourse(user, courseId);
  const draft = ensureDraft(course, user);
  const activity = requireActivity(draft, activityId);
  const material = requireMaterial(activity, materialId);
  activity.materials = activity.materials.filter((candidate) => candidate.id !== materialId);
  saveDraft(draft, user);
  // The file goes only when the live course no longer shows it.
  await releaseFiles([material.fileId]);
  return toBuilderCourse(user, course);
}
