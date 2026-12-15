// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';
// The upload of a PDF (three steps: signed link, bytes to the storage, server check).
import { deleteFile, saveFile } from '@/services/fileStorageService';

/*
 * The resources for one trainee through the API (Phase 9; backend Phase 5):
 *   GET    /api/users/:userId/resources          listTraineeResources(userId)                 { trainee, items, permissions: { canAdd } }
 *   POST   /api/users/:userId/resources          addTraineeResource(userId, values)           201 resource
 *   PATCH  /api/trainee-resources/:id            updateTraineeResource(id, values)            resource
 *   POST   /api/trainee-resources/:id/open       markTraineeResourceOpened(id)                resource (the trainee opened it)
 *   DELETE /api/trainee-resources/:id            removeTraineeResource(id)                    { id }
 *   GET    /api/trainee-resources?search=&traineeId=&kind=   listManagedTraineeResources(filters)   { items, total, trainees }
 *
 * A trainee's manager or trainer (or an admin) adds a PDF, a video link or an external link for that
 * one trainee (not the shared library, and not a course lesson). The server decides who may see and change them.
 * A PDF goes up first through fileStorageService.saveFile(file, 'pdf'); the body then names its fileId.
 *
 * The resource: { id, traineeId, kind, kindLabel, url, trainee, title, description, categoryId, categoryLabel,
 *   downloadable, instructions, file: { id, name, size, mimeType } | null, addedBy, addedAt, updatedAt, openedAt,
 *   permissions: { canRemove, canEdit } }.
 */

/**
 * The body the server accepts (it refuses unknown fields), with the fileId of a new PDF.
 * values.file: the File the form chose, or null. fileId stays null when no new PDF was chosen
 * (on an edit the server keeps the file the resource already has).
 */
async function toResourceBody(values) {
  const kind = values.kind ?? 'pdf';
  // Upload a chosen PDF first; a video or a link has no file.
  const uploaded = kind === 'pdf' && values.file ? await saveFile(values.file, 'pdf') : null;
  return {
    kind,
    title: values.title,
    description: values.description ?? '',
    categoryId: values.categoryId,
    // A PDF has no address.
    url: kind === 'pdf' ? '' : (values.url ?? ''),
    downloadable: values.downloadable ?? true,
    instructions: values.instructions ?? '',
    fileId: uploaded ? uploaded.id : null,
  };
}

/**
 * Send the body; when the save fails, delete the PDF this call uploaded (nothing uses it),
 * then throw the save's error so the form shows it.
 */
async function sendWithUpload(send, body) {
  try {
    return await send(body);
  } catch (error) {
    // A failed delete is not shown: the save error is the one the person must see.
    if (body.fileId) await deleteFile(body.fileId).catch(() => null);
    throw error;
  }
}

/**
 * GET /api/users/:userId/resources
 * 200: { trainee: { id, name }, items: [resource] (newest first), permissions: { canAdd } }
 * 404: USER_NOT_FOUND (also when the caller may not see this person)
 */
export function listTraineeResources(userId) {
  // The trainee's own list, or the list on a trainee profile.
  return api.get(`/users/${userId}/resources`);
}

/**
 * POST /api/users/:userId/resources
 * Body: { kind, title, description, categoryId, url, downloadable, instructions, fileId }   fileId: a ready PDF upload (kind pdf)
 * 201: resource
 * 403: FORBIDDEN (not the trainee's manager or trainer)   404: USER_NOT_FOUND
 * 409: RESOURCE_EXISTS (this trainee already has a resource with this title)
 * 413: FILE_TOO_LARGE   415: FILE_TYPE   422: VALIDATION_ERROR, FILE_EMPTY (the file errors have the field "file")
 */
export async function addTraineeResource(userId, values) {
  // Upload the PDF (when there is one), then make the resource.
  const body = await toResourceBody(values);
  return sendWithUpload((data) => api.post(`/users/${userId}/resources`, data), body);
}

/**
 * PATCH /api/trainee-resources/:id
 * Body: as POST. A new PDF replaces the old file; a PDF changed into a link lets go of its file.
 * 200: resource   403: FORBIDDEN   404: RESOURCE_NOT_FOUND   409: RESOURCE_EXISTS   413 / 415 / 422: the file or a field
 */
export async function updateTraineeResource(id, values) {
  // Upload a new PDF only when the form chose one.
  const body = await toResourceBody(values);
  return sendWithUpload((data) => api.patch(`/trainee-resources/${id}`, data), body);
}

/**
 * POST /api/trainee-resources/:id/open
 * The trainee opened the resource: only the first open is saved, so the manager sees it was read.
 * 200: resource   404: RESOURCE_NOT_FOUND (also for anyone but the trainee)
 */
export function markTraineeResourceOpened(id) {
  // Record the open.
  return api.post(`/trainee-resources/${id}/open`);
}

/**
 * DELETE /api/trainee-resources/:id
 * 200: { id }   403: FORBIDDEN   404: RESOURCE_NOT_FOUND
 * The server deletes the stored PDF that nothing else uses.
 */
export function removeTraineeResource(id) {
  // The trainee's manager or trainer, or an admin.
  return api.delete(`/trainee-resources/${id}`);
}

/**
 * GET /api/trainee-resources?search=&traineeId=&kind=
 * Every trainee resource of the trainees this staff member can see (admin: all; manager: team; trainer: trainees).
 * 200: { items: [resource] (newest first), total, trainees: [{ id, name }] (the people the caller may add resources for) }
 * 403: FORBIDDEN (trainees)
 */
export function listManagedTraineeResources({ search = '', traineeId = '', kind = '' } = {}) {
  // Empty filters are left out of the address.
  return api.get('/trainee-resources', { query: { search: String(search).trim(), traineeId, kind } });
}
