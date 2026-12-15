/**
 * Resources for one trainee (Phase 5): the backend of the mock's
 * client/src/services/traineeResourceService.js. A trainee's manager or trainer
 * (or an admin) adds a PDF, a video link or a web link for that one trainee.
 * The trainee sees it on the Resources page; people who can see the trainee's
 * profile see the list too.
 *
 *   GET    /users/:userId/resources            listTraineeResources
 *   POST   /users/:userId/resources            addTraineeResource     (a PDF: the id of an uploaded file)
 *   PATCH  /trainee-resources/:id              updateTraineeResource
 *   POST   /trainee-resources/:id/open         markTraineeResourceOpened (the trainee)
 *   DELETE /trainee-resources/:id              removeTraineeResource
 *   GET    /trainee-resources?search&traineeId&kind   listManagedTraineeResources (staff)
 */

const mongoose = require('mongoose');
const { TraineeResource, User } = require('../models');
const { ROLES, TRAINEE_RESOURCE_KIND_LABELS, TRAINEE_RESOURCE_CATEGORY_LABELS } = require('../models/enums');
const { ApiError } = require('../utils/ApiError');
const { canAssignCourse, canViewProfile, findVisibleUser, isTrainee, peopleScopeFilter } = require('./access.service');
const fileService = require('./file.service');
const { recordAudit } = require('./audit.service');
const { iso } = require('./presenters');
const { escapeRegex } = require('./user.service');

const notFound = () => new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'This resource does not exist.' });
const titleTaken = (trainee) =>
  new ApiError({ status: 409, code: 'RESOURCE_EXISTS', message: `${trainee.name} already has a resource with this title.`, field: 'title' });
const TITLE_COLLATION = { locale: 'en', strength: 2 };

/** The viewer may add, edit or remove resources for this trainee: the trainee's manager or trainer, or an admin. */
const canChangeResourcesOf = (viewer, trainee) => Boolean(trainee) && canAssignCourse(viewer, trainee);

// Who may open the PDF of a trainee resource: whoever may see the trainee's profile (the trainee too).
fileService.registerFileAccess(async (user, file) => {
  const rows = await TraineeResource.find({ fileId: file._id }).select('traineeId').lean();
  if (rows.length === 0) return false;
  const trainees = await User.find({ _id: mongoose.trusted({ $in: rows.map((row) => row.traineeId) }) });
  return trainees.some((trainee) => canViewProfile(user, trainee));
});

const personOf = (person) => (person ? { id: String(person._id), name: person.name, role: person.role } : null);

/** One resource as the mock sends it. people: Map id → User; files: Map id → file info. */
function toPublicResource(row, viewer, { people, files }) {
  const trainee = people.get(String(row.traineeId));
  const file = row.fileId ? files.get(String(row.fileId)) : null;
  const mayChange = canChangeResourcesOf(viewer, trainee);
  return {
    id: String(row._id),
    traineeId: String(row.traineeId),
    kind: row.kind,
    kindLabel: TRAINEE_RESOURCE_KIND_LABELS[row.kind],
    url: row.url || null,
    trainee: personOf(trainee),
    title: row.title,
    description: row.description ?? '',
    categoryId: row.categoryId,
    categoryLabel: TRAINEE_RESOURCE_CATEGORY_LABELS[row.categoryId] ?? row.categoryId,
    downloadable: row.downloadable,
    instructions: row.instructions ?? '',
    file: file ? { id: file.id, name: file.name, size: file.size, mimeType: file.mimeType } : null,
    addedBy: personOf(people.get(String(row.addedById))),
    addedAt: iso(row.createdAt),
    updatedAt: iso(row.editedAt),
    openedAt: iso(row.openedAt),
    permissions: { canRemove: mayChange, canEdit: mayChange },
  };
}

/** The people and files that some rows name. */
async function lookupsFor(rows) {
  const personIds = [...new Set(rows.flatMap((row) => [String(row.traineeId), String(row.addedById)]))];
  const [people, files] = await Promise.all([
    User.find({ _id: mongoose.trusted({ $in: personIds }) }),
    fileService.fileInfoMap(rows.map((row) => row.fileId)),
  ]);
  return { people: new Map(people.map((person) => [String(person._id), person])), files };
}

const present = async (rows, viewer) => {
  const lookups = await lookupsFor(rows);
  return rows.map((row) => toPublicResource(row, viewer, lookups));
};

/** The row and its trainee when the viewer may see the trainee's profile; 404 otherwise. */
async function requireVisibleRow(viewer, id) {
  const row = mongoose.isValidObjectId(id) ? await TraineeResource.findById(id) : null;
  const trainee = row ? await User.findById(row.traineeId) : null;
  if (!row || !trainee || !canViewProfile(viewer, trainee)) throw notFound();
  return { row, trainee };
}

/** 409 when the trainee has another resource with this title (case ignored). */
async function requireFreeTitle(trainee, title, exceptId = null) {
  const filter = { traineeId: trainee._id, title };
  if (exceptId) filter._id = mongoose.trusted({ $ne: exceptId });
  if (await TraineeResource.exists(filter).collation(TITLE_COLLATION)) throw titleTaken(trainee);
}

/** 422 unless the PDF is a ready "pdf" upload the viewer may attach (their own, or any for an admin). */
const requirePdf = (viewer, fileId) =>
  fileService.requireUsableFile(viewer, fileId, 'pdf', { field: 'fileId', message: 'Upload the PDF first.' }).then((file) => {
    if (!file) throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Upload the PDF first.', field: 'fileId' });
    return file;
  });

/** Saves a row; the unique title index turns a same-moment duplicate into 409. */
async function saveRow(row, trainee) {
  try {
    await row.save();
  } catch (error) {
    if (error.code === 11000) throw titleTaken(trainee);
    throw error;
  }
}

/**
 * GET /users/:userId/resources
 * 200: { trainee: { id, name }, items: [resource] (newest first), permissions: { canAdd } }   404 USER_NOT_FOUND
 */
async function listTraineeResources(viewer, userId) {
  const trainee = await findVisibleUser(viewer, userId);
  const rows = await TraineeResource.find({ traineeId: trainee._id }).sort({ createdAt: -1, _id: -1 });
  return {
    trainee: { id: String(trainee._id), name: trainee.name },
    items: await present(rows, viewer),
    permissions: { canAdd: isTrainee(trainee) && canChangeResourcesOf(viewer, trainee) },
  };
}

/**
 * POST /users/:userId/resources
 * Body: { kind, title, description, categoryId, url, downloadable, instructions, fileId }   (fileId: an uploaded PDF, kind pdf)
 * 201 resource   403 FORBIDDEN   404 USER_NOT_FOUND   409 RESOURCE_EXISTS   422
 */
async function addTraineeResource(viewer, userId, values, { ctx }) {
  const trainee = await findVisibleUser(viewer, userId);
  if (!isTrainee(trainee) || !canChangeResourcesOf(viewer, trainee)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only the trainee’s manager, trainer or an admin can add resources.' });
  }
  await requireFreeTitle(trainee, values.title);
  const file = values.kind === 'pdf' ? await requirePdf(viewer, values.fileId) : null;
  const row = new TraineeResource({
    traineeId: trainee._id,
    kind: values.kind,
    title: values.title,
    description: values.description,
    categoryId: values.categoryId,
    fileId: file?._id ?? null,
    url: values.kind === 'pdf' ? null : values.url,
    downloadable: values.downloadable,
    instructions: values.instructions,
    addedById: viewer._id,
  });
  await saveRow(row, trainee);
  await recordAudit({ actor: viewer, action: 'traineeResource.create', target: { type: 'traineeResource', id: row._id }, changes: { traineeId: String(trainee._id), title: row.title }, ctx });
  return (await present([row], viewer))[0];
}

/**
 * PATCH /trainee-resources/:id  Body: as add; fileId is optional for a PDF that already has one.
 * A new PDF replaces the old file (the old one goes after the save). A PDF changed into a link
 * lets go of its file; a link changed into a PDF needs a file.
 * 200 resource   403   404   409   422
 */
async function updateTraineeResource(viewer, id, values, { ctx }) {
  const { row, trainee } = await requireVisibleRow(viewer, id);
  if (!canChangeResourcesOf(viewer, trainee)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only the trainee’s manager, trainer or an admin can change resources.' });
  }
  await requireFreeTitle(trainee, values.title, row._id);
  const oldFileId = row.fileId ? String(row.fileId) : null;
  let fileId = null;
  if (values.kind === 'pdf') {
    const keepsOld = oldFileId && (!values.fileId || values.fileId === oldFileId);
    fileId = keepsOld ? oldFileId : String((await requirePdf(viewer, values.fileId))._id);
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
    editedAt: new Date(),
  });
  await saveRow(row, trainee);
  if (oldFileId && oldFileId !== fileId) await fileService.releaseFiles([oldFileId]);
  await recordAudit({ actor: viewer, action: 'traineeResource.update', target: { type: 'traineeResource', id: row._id }, changes: { title: row.title, kind: row.kind }, ctx });
  return (await present([row], viewer))[0];
}

/** POST /trainee-resources/:id/open: the trainee opened it; the first time is saved. 200 resource   404 */
async function markTraineeResourceOpened(viewer, id) {
  const row = mongoose.isValidObjectId(id) ? await TraineeResource.findById(id) : null;
  if (!row || String(row.traineeId) !== String(viewer._id)) throw notFound();
  if (!row.openedAt) {
    // Only the first open counts, also when two requests come at the same moment.
    await TraineeResource.updateOne({ _id: row._id, openedAt: null }, { $set: { openedAt: new Date() } });
  }
  return (await present([await TraineeResource.findById(row._id)], viewer))[0];
}

/** DELETE /trainee-resources/:id → { id }   403 FORBIDDEN   404 RESOURCE_NOT_FOUND */
async function removeTraineeResource(viewer, id, { ctx }) {
  const { row, trainee } = await requireVisibleRow(viewer, id);
  if (!canChangeResourcesOf(viewer, trainee) && viewer.role !== ROLES.ADMIN) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only the trainee’s manager or trainer can remove resources.' });
  }
  await TraineeResource.deleteOne({ _id: row._id });
  await fileService.releaseFiles([row.fileId]);
  await recordAudit({ actor: viewer, action: 'traineeResource.delete', target: { type: 'traineeResource', id: row._id }, changes: { title: row.title }, ctx });
  return { id: String(row._id) };
}

/**
 * GET /trainee-resources?search=&traineeId=&kind=
 * Every resource of the trainees this staff member can see (admin: all; manager: team; trainer: trainees).
 * 200: { items (newest first), total, trainees: [{ id, name }] (the ones they may add for) }
 */
async function listManagedTraineeResources(viewer, { search = '', traineeId = '', kind = '' }) {
  const visible = await User.find({ ...peopleScopeFilter(viewer), role: ROLES.EMPLOYEE });
  const byId = new Map(visible.map((person) => [String(person._id), person]));
  const filter = { traineeId: mongoose.trusted({ $in: visible.map((person) => person._id) }) };
  if (traineeId) filter.traineeId = byId.has(traineeId) ? byId.get(traineeId)._id : null;
  if (kind) filter.kind = kind;
  let rows = await TraineeResource.find(filter).sort({ createdAt: -1, _id: -1 });
  const words = search.trim();
  if (words) {
    const pattern = new RegExp(escapeRegex(words), 'i');
    rows = rows.filter((row) => [row.title, row.description, byId.get(String(row.traineeId))?.name ?? ''].some((value) => pattern.test(value)));
  }
  const items = await present(rows, viewer);
  return {
    items,
    total: items.length,
    trainees: visible
      .filter((person) => canChangeResourcesOf(viewer, person))
      .map((person) => ({ id: String(person._id), name: person.name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

module.exports = {
  listTraineeResources,
  addTraineeResource,
  updateTraineeResource,
  markTraineeResourceOpened,
  removeTraineeResource,
  listManagedTraineeResources,
};
