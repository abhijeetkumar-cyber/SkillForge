// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';
// The file upload (three steps) and the clean-up of an upload that nothing uses.
import { deleteFile, saveFile } from '@/services/fileStorageService';

/*
 * The course builder through the API (Phase 9; backend Phase 4, courseBuilder.service.js).
 * A trainer builds and edits their own courses; an admin can open, edit, publish and archive every course.
 * Managers and trainees get 403. Another trainer's course answers 404 COURSE_NOT_FOUND.
 *
 * Drafts and publishing (the server keeps the rules):
 * - Every builder change goes to the course's draft on the server. Trainees do not see the draft.
 * - "Publish" copies the draft to the live course. "Discard changes" removes the draft.
 * - Two editors who save at the same moment: the second gets 409 DRAFT_CHANGED (reload, then try again).
 * - Files: the browser uploads a file first (fileStorageService.saveFile), then sends its id.
 *   The server deletes a replaced file only when no live course and no draft uses it any more.
 *
 * The module, activity and material addresses carry the course id (a module lives in its course's draft).
 * Every change answers with the builder course (the getCourseForEdit shape, draft version).
 *
 *   GET    /api/manage/courses                                           listManagedCourses(filters)
 *          → { items, summary: { total, draft, published, archived, withChanges }, categories }
 *   POST   /api/manage/courses                                           createCourse(values)          → 201 builder course
 *   GET    /api/manage/courses/:id?version=draft|live                    getCourseForEdit(id, { version })
 *          → { version, course, modules, draft, assignments, publishProblems, permissions }
 *   POST   /api/manage/courses/:id/duplicate                             duplicateCourse(id)           → 201 builder course of the copy
 *   PATCH  /api/manage/courses/:id                                       updateCourse(id, values)
 *   PUT    /api/manage/courses/:id/thumbnail  { fileId }                 setCourseThumbnail(id, file | null)
 *   POST   /api/manage/courses/:id/publish                               publishCourse(id)
 *   DELETE /api/manage/courses/:id/draft                                 discardDraft(id)
 *   POST   /api/manage/courses/:id/status  { status }                    setCourseStatus(id, status)
 *   DELETE /api/manage/courses/:id                                       deleteCourse(id)              → { id }
 *   POST   /api/manage/courses/:id/modules                               addModule(courseId, values)   → 201
 *   PATCH  /api/manage/courses/:id/modules/:moduleId                     updateModule(courseId, moduleId, values)
 *   DELETE /api/manage/courses/:id/modules/:moduleId                     deleteModule(courseId, moduleId)
 *   POST   /api/manage/courses/:id/modules/:moduleId/move                moveModule(courseId, moduleId, 'up' | 'down')
 *   POST   /api/manage/courses/:id/modules/:moduleId/duplicate           duplicateModule(courseId, moduleId)   → 201
 *   POST   /api/manage/courses/:id/modules/:moduleId/activities          addActivity(courseId, moduleId, values) → 201 { ...course, createdId }
 *   PATCH  /api/manage/courses/:id/activities/:activityId                updateActivity(courseId, activityId, values)
 *   DELETE /api/manage/courses/:id/activities/:activityId                deleteActivity(courseId, activityId)
 *   POST   /api/manage/courses/:id/activities/:activityId/move           moveActivity(courseId, activityId, 'up' | 'down')
 *   POST   /api/manage/courses/:id/activities/:activityId/module         moveActivityToModule(courseId, activityId, moduleId)
 *   POST   /api/manage/courses/:id/activities/:activityId/materials      addMaterial(courseId, activityId, values)   → 201
 *   PATCH  /api/manage/courses/:id/activities/:activityId/materials/:mid updateMaterial(courseId, activityId, materialId, values)
 *   POST   /api/manage/courses/:id/activities/:activityId/materials/:mid/move  moveMaterial(courseId, activityId, materialId, direction)
 *   DELETE /api/manage/courses/:id/activities/:activityId/materials/:mid removeMaterial(courseId, activityId, materialId)
 *
 * Errors: 403 FORBIDDEN, 404 COURSE_NOT_FOUND / MODULE_NOT_FOUND / ACTIVITY_NOT_FOUND / MATERIAL_NOT_FOUND,
 * 409 COURSE_EXISTS, DRAFT_CHANGED, NO_CHANGES, ACTIVITY_IN_USE, MODULE_IN_USE, COURSE_IN_USE, FINAL_SLOT_TAKEN,
 * INVALID_STATUS_CHANGE, TOO_MANY_MATERIALS, 422 VALIDATION_ERROR, COURSE_NOT_READY, FINAL_ASSESSMENT_RULE.
 */

/** The address of one course, with the id made safe for a URL. */
function coursePath(courseId) {
  return `/manage/courses/${encodeURIComponent(courseId)}`;
}

/** The address of one module of a course. */
function modulePath(courseId, moduleId) {
  return `${coursePath(courseId)}/modules/${encodeURIComponent(moduleId)}`;
}

/** The address of one lesson or assessment of a course. */
function activityPath(courseId, activityId) {
  return `${coursePath(courseId)}/activities/${encodeURIComponent(activityId)}`;
}

/** The address of one material of an activity. */
function materialPath(courseId, activityId, materialId) {
  return `${activityPath(courseId, activityId)}/materials/${encodeURIComponent(materialId)}`;
}

/**
 * Upload a file, then run the request that uses its id.
 * When the request fails, the new upload is removed (nothing uses it), and the error goes on to the form.
 */
async function withUploadedFile(file, kind, send) {
  // No new file: only the request.
  if (!file) return send(null);
  // 1. The upload. A failed upload keeps the old file (the request never runs).
  const stored = await saveFile(file, kind);
  try {
    // 2. The request with the id of the ready file.
    return await send(stored.id);
  } catch (error) {
    // The upload is not used: remove it. A failed clean-up changes nothing for the user.
    await deleteFile(stored.id).catch(() => null);
    throw error;
  }
}

/** The form values without the File object (the server gets only the file id). */
function withoutFile(values) {
  // A copy of the fields as the form sent them, without "file".
  const rest = { ...values };
  delete rest.file;
  return rest;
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
export function listManagedCourses({ search = '', status = '', categoryId = '', assigned = '', sort = 'updated' } = {}) {
  // Empty filters are left out of the address.
  return api.get('/manage/courses', { query: { search, status, categoryId, assigned, sort } });
}

/**
 * GET /api/manage/courses/:id?version=draft|live
 * 200: { version, course, modules: [{ ..., activities: [activity with materials and usage] }], draft, assignments, publishProblems, permissions }
 * 403: FORBIDDEN   404: COURSE_NOT_FOUND
 */
export function getCourseForEdit(courseId, { version = 'draft' } = {}) {
  return api.get(coursePath(courseId), { query: { version } });
}

/**
 * POST /api/manage/courses  Body: the course details form
 * A trainer creates a draft course that they own. Trainees never see it until it is published.
 * 201: the builder course   403: FORBIDDEN   409: COURSE_EXISTS (field "title")   422: VALIDATION_ERROR
 */
export function createCourse(values) {
  return api.post('/manage/courses', values);
}

/**
 * POST /api/manage/courses/:id/duplicate
 * A new draft course with a copy of everything (the latest version). Its files are copied on the server.
 * 201: the builder course of the copy
 */
export function duplicateCourse(courseId) {
  return api.post(`${coursePath(courseId)}/duplicate`);
}

/**
 * PATCH /api/manage/courses/:id  Body: the course details form  (saved in the draft)
 * 200: the builder course   404: COURSE_NOT_FOUND   409: COURSE_EXISTS, DRAFT_CHANGED   422: VALIDATION_ERROR
 */
export function updateCourse(courseId, values) {
  return api.patch(coursePath(courseId), values);
}

/**
 * Upload the picture (kind "thumbnail"), then PUT /api/manage/courses/:id/thumbnail { fileId }.
 * file null: { fileId: null } removes the picture.  (saved in the draft)
 * 200: the builder course   413/415/422: the file does not fit the thumbnail rules (field "file")
 */
export function setCourseThumbnail(courseId, file) {
  return withUploadedFile(file, 'thumbnail', (fileId) => api.put(`${coursePath(courseId)}/thumbnail`, { fileId }));
}

/**
 * POST /api/manage/courses/:id/publish
 * Copies the draft to the live course (trainees see it at once). A draft course becomes published.
 * 200: the builder course
 * 409: NO_CHANGES, ACTIVITY_IN_USE, COURSE_EXISTS, DRAFT_CHANGED   422: COURSE_NOT_READY (the first problem in the message)
 */
export function publishCourse(courseId) {
  return api.post(`${coursePath(courseId)}/publish`);
}

/**
 * DELETE /api/manage/courses/:id/draft
 * Throws the unpublished changes away. Files only the draft used are deleted on the server.
 * 200: the builder course (the live version)   409: NO_CHANGES
 */
export function discardDraft(courseId) {
  return api.delete(`${coursePath(courseId)}/draft`);
}

/**
 * POST /api/manage/courses/:id/status  Body: { status }
 *   archived:  published → archived      published: archived → published (restore)
 *   draft:     published → draft, only while nobody has the course
 * 200: the builder course   409: COURSE_IN_USE, INVALID_STATUS_CHANGE
 */
export function setCourseStatus(courseId, status) {
  return api.post(`${coursePath(courseId)}/status`, { status });
}

/**
 * DELETE /api/manage/courses/:id  (a draft course that nobody has)
 * 200: { id }   409: COURSE_IN_USE (published, archived or assigned: archive it instead)
 */
export function deleteCourse(courseId) {
  return api.delete(coursePath(courseId));
}

// ---------------------------------------------------------------------------
// Modules (all changes go to the draft)
// ---------------------------------------------------------------------------

/** POST /api/manage/courses/:id/modules  Body: { title, description }  201: the builder course */
export function addModule(courseId, values) {
  return api.post(`${coursePath(courseId)}/modules`, values);
}

/** PATCH /api/manage/courses/:id/modules/:moduleId  Body: { title, description }  200: the builder course (the final module keeps its title) */
export function updateModule(courseId, moduleId, values) {
  return api.patch(modulePath(courseId, moduleId), values);
}

/**
 * DELETE /api/manage/courses/:id/modules/:moduleId  (with its lessons and assessments)
 * 200: the builder course   409: MODULE_IN_USE   422: FINAL_ASSESSMENT_RULE
 */
export function deleteModule(courseId, moduleId) {
  return api.delete(modulePath(courseId, moduleId));
}

/** POST /api/manage/courses/:id/modules/:moduleId/move  Body: { direction: 'up' | 'down' }  200: the builder course */
export function moveModule(courseId, moduleId, direction) {
  return api.post(`${modulePath(courseId, moduleId)}/move`, { direction });
}

/** POST /api/manage/courses/:id/modules/:moduleId/duplicate  201: the builder course (the copy comes right after) */
export function duplicateModule(courseId, moduleId) {
  return api.post(`${modulePath(courseId, moduleId)}/duplicate`);
}

// ---------------------------------------------------------------------------
// Lessons and assessments (activities)
// ---------------------------------------------------------------------------

/**
 * POST /api/manage/courses/:id/modules/:moduleId/activities  Body: the activity form (type picks the fields)
 * An uploaded video is already a ready file: the form sends its id as videoFileId.
 * 201: { ...builder course, createdId }   409: FINAL_SLOT_TAKEN   422: VALIDATION_ERROR, FINAL_ASSESSMENT_RULE
 */
export function addActivity(courseId, moduleId, values) {
  return api.post(`${modulePath(courseId, moduleId)}/activities`, values);
}

/**
 * PATCH /api/manage/courses/:id/activities/:activityId  Body: the activity form
 * The type cannot change. Results and submissions of trainees who already did it are kept.
 * 200: the builder course   422: VALIDATION_ERROR
 */
export function updateActivity(courseId, activityId, values) {
  return api.patch(activityPath(courseId, activityId), values);
}

/**
 * DELETE /api/manage/courses/:id/activities/:activityId
 * 200: the builder course   409: ACTIVITY_IN_USE (a trainee completed it)
 */
export function deleteActivity(courseId, activityId) {
  return api.delete(activityPath(courseId, activityId));
}

/**
 * POST /api/manage/courses/:id/activities/:activityId/move  Body: { direction: 'up' | 'down' }
 * One place in its module; at the edge of a module it goes into the next (or previous) module.
 * 200: the builder course   422: FINAL_ASSESSMENT_RULE
 */
export function moveActivity(courseId, activityId, direction) {
  return api.post(`${activityPath(courseId, activityId)}/move`, { direction });
}

/**
 * POST /api/manage/courses/:id/activities/:activityId/module  Body: { moduleId }
 * The item goes to the end of another module.
 * 200: the builder course   404: MODULE_NOT_FOUND   422: FINAL_ASSESSMENT_RULE
 */
export function moveActivityToModule(courseId, activityId, moduleId) {
  return api.post(`${activityPath(courseId, activityId)}/module`, { moduleId });
}

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

/**
 * Upload the file of a file kind (pdf, video, slides, file) first, then
 * POST /api/manage/courses/:id/activities/:activityId/materials
 * Body: { kind, title, description, url, text, downloadable, fileId }
 * 201: the builder course   413/415/422: the file does not fit (field "file")   409: TOO_MANY_MATERIALS
 */
export function addMaterial(courseId, activityId, values) {
  // The form sends the chosen File as values.file (null for links and notes).
  return withUploadedFile(values?.file, values?.kind, (fileId) =>
    api.post(`${activityPath(courseId, activityId)}/materials`, { ...withoutFile(values), fileId }),
  );
}

/**
 * Upload a replacement file (when one was chosen), then
 * PATCH /api/manage/courses/:id/activities/:activityId/materials/:materialId
 * Body: { title, description, url, text, downloadable, fileId? }. The kind stays.
 * The draft points to the new file at once; trainees keep the old one until the draft is published.
 * 200: the builder course   413/415/422: the new file does not fit
 */
export function updateMaterial(courseId, activityId, materialId, values) {
  // The edit form keeps the material's kind in values.kind: it picks the upload rules. The server ignores it.
  return withUploadedFile(values?.file, values?.kind, (fileId) =>
    // No new file: no fileId, so the material keeps its file.
    api.patch(materialPath(courseId, activityId, materialId), fileId ? { ...withoutFile(values), fileId } : withoutFile(values)),
  );
}

/** POST /api/manage/courses/:id/activities/:activityId/materials/:materialId/move  Body: { direction }  200: the builder course */
export function moveMaterial(courseId, activityId, materialId, direction) {
  return api.post(`${materialPath(courseId, activityId, materialId)}/move`, { direction });
}

/** DELETE /api/manage/courses/:id/activities/:activityId/materials/:materialId  200: the builder course   404: MATERIAL_NOT_FOUND */
export function removeMaterial(courseId, activityId, materialId) {
  return api.delete(materialPath(courseId, activityId, materialId));
}
