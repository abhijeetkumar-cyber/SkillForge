// The category labels and the PDF kind.
import { MATERIAL_KINDS, TRAINEE_RESOURCE_CATEGORY_LABELS } from '@/constants/courses';
// The role values.
import { ROLES } from '@/constants/roles';
// The tables.
import { saveTraineeResources, traineeResources } from '@/data/traineeResources';
import { users } from '@/data/users';
// wait() imitates network time.
import { wait } from '@/lib/wait';
// The "Add PDF" form schema (checked again here).
import { TRAINEE_RESOURCE_KIND_LABELS, traineeResourceSchema } from '@/schemas/traineeResourceSchemas';
// The access rules.
import { canAssignCourse, canViewProfile, findVisibleUser, isTrainee, peopleVisibleTo, requireRole } from '@/services/accessRules';
// The error every service throws.
import { ApiError } from '@/services/apiError';
// The browser file store.
import { deleteFile, findFile, registerFileAccess, saveFile } from '@/services/fileStorageService';
// The logged-in user of this "request", or a 401 error.
import { requireRequestUser } from '@/services/mockSession';
// Check a body with a schema, or throw 422.
import { parseBody } from '@/services/validate';

/*
 * Mock of the trainee resources API (Phase 2: Express + Prisma + Supabase Storage):
 *   GET    /api/users/:userId/resources          listTraineeResources(userId)
 *   POST   /api/users/:userId/resources          addTraineeResource(userId, values)   (multipart: file + fields)
 *   PATCH  /api/trainee-resources/:id            updateTraineeResource(id, values)    (multipart: an optional new PDF)
 *   POST   /api/trainee-resources/:id/open       markTraineeResourceOpened(id)        (the trainee opened it)
 *   DELETE /api/trainee-resources/:id            removeTraineeResource(id)
 *   GET    /api/trainee-resources?search=&traineeId=&kind=   listManagedTraineeResources(filters)   (staff: every resource they can see)
 *
 * A trainee's manager or trainer (or an admin) adds a PDF, a video link or an external link for that
 * one trainee (not the shared library, and not a course lesson).
 * The trainee sees it on the Resources page; the people who can see the trainee's profile see the list too.
 */

// Fake network time, in milliseconds.
const LATENCY_MS = 350;

/** The name of a user, or null. */
function personOf(userId) {
  const person = users.find((candidate) => candidate.id === userId);
  return person ? { id: person.id, name: person.name, role: person.role } : null;
}

/** One resource as the API sends it. */
function toPublicResource(row, viewer) {
  const file = findFile(row.fileId);
  return {
    id: row.id,
    traineeId: row.traineeId,
    // Rows from before kinds existed are PDFs.
    kind: row.kind ?? 'pdf',
    kindLabel: TRAINEE_RESOURCE_KIND_LABELS[row.kind ?? 'pdf'],
    // The address of a video or a link, or null for a PDF.
    url: row.url || null,
    trainee: personOf(row.traineeId),
    title: row.title,
    description: row.description,
    categoryId: row.categoryId,
    categoryLabel: TRAINEE_RESOURCE_CATEGORY_LABELS[row.categoryId] ?? row.categoryId,
    downloadable: row.downloadable,
    instructions: row.instructions,
    file: file ? { id: file.id, name: file.name, size: file.size, mimeType: file.mimeType } : null,
    addedBy: personOf(row.addedById),
    addedAt: row.addedAt,
    updatedAt: row.updatedAt ?? null,
    openedAt: row.openedAt ?? null,
    permissions: {
      // The person who added it, or the trainee's manager or trainer, may remove it.
      canRemove: canChangeResourcesOf(viewer, users.find((person) => person.id === row.traineeId)),
      // The same people may edit it (title, link, a new PDF).
      canEdit: canChangeResourcesOf(viewer, users.find((person) => person.id === row.traineeId)),
    },
  };
}

/** true when the viewer may add, edit or remove resources for this trainee: the trainee's manager or trainer, or an admin. */
function canChangeResourcesOf(viewer, trainee) {
  return Boolean(trainee) && canAssignCourse(viewer, trainee);
}

// A file of a trainee resource opens for the trainee and for everyone who may see the trainee's profile.
registerFileAccess((user, fileId) => {
  const row = traineeResources.find((candidate) => candidate.fileId === fileId);
  if (!row) return false;
  const trainee = users.find((person) => person.id === row.traineeId);
  return Boolean(trainee) && canViewProfile(user, trainee);
});

/**
 * GET /api/users/:userId/resources
 * 200: { trainee: { id, name }, items: [resource] (newest first), permissions: { canAdd } }
 * 404: USER_NOT_FOUND (also when the viewer may not see this person)
 */
export async function listTraineeResources(userId) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  const trainee = findVisibleUser(viewer, userId);
  const items = traineeResources
    .filter((row) => row.traineeId === trainee.id)
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
    .map((row) => toPublicResource(row, viewer));
  return { trainee: { id: trainee.id, name: trainee.name }, items, permissions: { canAdd: isTrainee(trainee) && canChangeResourcesOf(viewer, trainee) } };
}

/**
 * POST /api/users/:userId/resources  (multipart)
 * Body: { kind, title, description, categoryId, url, downloadable, instructions, file }   file: a PDF (kind pdf), 25 MB or less
 * 201: resource
 * 403: FORBIDDEN (not the trainee's manager or trainer)   404: USER_NOT_FOUND
 * 409: RESOURCE_EXISTS (this trainee already has a resource with this title)
 * 413: FILE_TOO_LARGE   415: FILE_TYPE   422: VALIDATION_ERROR, FILE_EMPTY   507: STORAGE_FULL
 */
export async function addTraineeResource(userId, input) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  const trainee = findVisibleUser(viewer, userId);
  if (!isTrainee(trainee) || !canChangeResourcesOf(viewer, trainee)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only the trainee’s manager, trainer or an admin can add resources.' });
  }
  const values = parseBody(traineeResourceSchema, input);
  // No duplicates: one title once per trainee.
  const key = values.title.toLowerCase();
  if (traineeResources.some((row) => row.traineeId === trainee.id && row.title.toLowerCase() === key)) {
    throw new ApiError({ status: 409, code: 'RESOURCE_EXISTS', message: `${trainee.name} already has a resource with this title.`, field: 'title' });
  }
  // Store the PDF (this checks the type and size).
  // A PDF needs a file (saveFile checks the type and the size); a video or a link has only its address.
  const stored = values.kind === 'pdf' ? await saveFile(input?.file, MATERIAL_KINDS.PDF) : null;
  const row = {
    id: `trs_${crypto.randomUUID()}`,
    traineeId: trainee.id,
    title: values.title,
    description: values.description,
    categoryId: values.categoryId,
    kind: values.kind,
    fileId: stored ? stored.id : null,
    url: values.kind === 'pdf' ? null : values.url,
    downloadable: values.downloadable,
    instructions: values.instructions,
    addedById: viewer.id,
    addedAt: new Date().toISOString(),
    updatedAt: null,
    openedAt: null,
  };
  traineeResources.push(row);
  saveTraineeResources();
  return toPublicResource(row, viewer);
}

/**
 * POST /api/trainee-resources/:id/open
 * The trainee opened the resource: the first time is saved, so the manager sees it was read.
 * 200: resource   404: RESOURCE_NOT_FOUND
 */
export async function markTraineeResourceOpened(id) {
  const viewer = requireRequestUser();
  await wait(150);
  const row = traineeResources.find((candidate) => candidate.id === id);
  // Only the trainee's own resources.
  if (!row || row.traineeId !== viewer.id) throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'This resource does not exist.' });
  if (!row.openedAt) {
    row.openedAt = new Date().toISOString();
    saveTraineeResources();
  }
  return toPublicResource(row, viewer);
}

/**
 * DELETE /api/trainee-resources/:id
 * 200: { id }   403: FORBIDDEN   404: RESOURCE_NOT_FOUND
 */
export async function removeTraineeResource(id) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  const row = traineeResources.find((candidate) => candidate.id === id);
  const trainee = row ? users.find((person) => person.id === row.traineeId) : null;
  if (!row || !trainee || !canViewProfile(viewer, trainee)) {
    throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'This resource does not exist.' });
  }
  if (!canChangeResourcesOf(viewer, trainee) && viewer.role !== ROLES.ADMIN) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only the trainee’s manager or trainer can remove resources.' });
  }
  // A PDF frees its stored file; a link has none.
  if (row.fileId) await deleteFile(row.fileId);
  traineeResources.splice(traineeResources.indexOf(row), 1);
  saveTraineeResources();
  return { id };
}

/**
 * PATCH /api/trainee-resources/:id  (multipart)
 * Body: { kind, title, description, categoryId, url, downloadable, instructions, file? }
 * A new PDF replaces the old file (the old file is deleted after the new one is saved).
 * Changing a PDF into a link deletes the file; changing a link into a PDF needs a file.
 * 200: resource   403: FORBIDDEN   404: RESOURCE_NOT_FOUND   409: RESOURCE_EXISTS   413 / 415 / 422: the file or a field
 */
export async function updateTraineeResource(id, input) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  // The row and its trainee; 404 when the viewer cannot see the trainee.
  const row = traineeResources.find((candidate) => candidate.id === id);
  const trainee = row ? users.find((person) => person.id === row.traineeId) : null;
  if (!row || !trainee || !canViewProfile(viewer, trainee)) {
    throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'This resource does not exist.' });
  }
  if (!canChangeResourcesOf(viewer, trainee)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only the trainee’s manager, trainer or an admin can change resources.' });
  }
  const values = parseBody(traineeResourceSchema, input);
  // Another resource of the same trainee with the same title: two rows the trainee cannot tell apart.
  const key = values.title.toLowerCase();
  if (traineeResources.some((other) => other.id !== row.id && other.traineeId === trainee.id && other.title.toLowerCase() === key)) {
    throw new ApiError({ status: 409, code: 'RESOURCE_EXISTS', message: `${trainee.name} already has a resource with this title.`, field: 'title' });
  }
  // The file this row has now (kept, replaced or dropped below).
  const oldFileId = row.fileId ?? null;
  let fileId = oldFileId;
  if (values.kind === 'pdf') {
    // A new file was chosen, or a PDF row has no file yet (it was a link before): save the new file first.
    if (input?.file || !oldFileId) fileId = (await saveFile(input?.file, MATERIAL_KINDS.PDF)).id;
  } else {
    // A link has no file.
    fileId = null;
  }
  Object.assign(row, {
    kind: values.kind,
    title: values.title,
    description: values.description,
    categoryId: values.categoryId,
    url: values.kind === 'pdf' ? null : values.url,
    downloadable: values.downloadable,
    instructions: values.instructions,
    fileId,
    updatedAt: new Date().toISOString(),
  });
  saveTraineeResources();
  // Delete the old file only after the row points to the new one (a failed save keeps the old file).
  if (oldFileId && oldFileId !== fileId) await deleteFile(oldFileId);
  return toPublicResource(row, viewer);
}

/**
 * GET /api/trainee-resources?search=&traineeId=&kind=
 * Every trainee resource of the trainees this staff member can see (admin: all; manager: team; trainer: trainees).
 * 200: { items: [resource] (newest first), trainees: [{ id, name }] (the filter menu and the "Add" form), total }
 * 403: FORBIDDEN (trainees)
 */
export async function listManagedTraineeResources({ search = '', traineeId = '', kind = '' } = {}) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only staff can see the resources of trainees.');
  // The trainees this viewer can see.
  const visible = (peopleVisibleTo(viewer) ?? []).filter(isTrainee);
  const visibleIds = new Set(visible.map((person) => person.id));
  const text = String(search).trim().toLowerCase();
  const items = traineeResources
    .filter((row) => visibleIds.has(row.traineeId))
    .filter((row) => !traineeId || row.traineeId === traineeId)
    .filter((row) => !kind || (row.kind ?? 'pdf') === kind)
    .filter((row) => !text || [row.title, row.description, users.find((person) => person.id === row.traineeId)?.name ?? ''].some((value) => value.toLowerCase().includes(text)))
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
    .map((row) => toPublicResource(row, viewer));
  return {
    items,
    total: items.length,
    // Only the trainees the viewer may add resources for (active ones).
    trainees: visible
      .filter((person) => canChangeResourcesOf(viewer, person))
      .map((person) => ({ id: person.id, name: person.name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}
