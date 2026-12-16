/**
 * Uploaded files (Phase 5): the presigned upload, the check of what arrived,
 * download links, and the helpers other services use (in use? copy, release).
 * The backend of the mock's client/src/services/fileStorageService.js.
 *
 * Upload in three steps (the API never carries the bytes):
 *   1. POST /files/uploads { kind, name, size, mimeType }
 *      → checks the kind's rules (FILE_RULES), saves a "pending" File row,
 *        answers a signed upload URL (STORAGE_UPLOAD_URL_SECONDS).
 *   2. The browser PUTs the bytes to that URL (straight to B2).
 *   3. POST /files/uploads/:fileId/complete
 *      → reads the real size and the first bytes from storage; a file that is too
 *        large, empty or not what its ending says is deleted at once (413 / 422 / 415);
 *        otherwise the row becomes "ready" and other services may use its id.
 *
 * Who may open a file (GET /files/:id/url): its uploader, or anyone an owner
 * service allows (registerFileAccess, as in the mock): course files
 * (courseFiles.service.js), trainee resources, hand-ins (submission.service.js).
 * "Not yours" gives the same 404 as "does not exist".
 */

const mongoose = require('mongoose');
const { File, Course, CourseDraft, Activity, TraineeResource, Resource, Submission } = require('../models');
const { FILE_RULES, FILE_STATUS, ROLES } = require('../models/enums');
const { env } = require('../config/env');
const { ApiError } = require('../utils/ApiError');
const { contentMatches, extensionOf, MIME_BY_EXTENSION } = require('../utils/fileType');
const { storage } = require('./storage');
const { iso } = require('./presenters');
const { logger: appLogger } = require('../utils/logger');

// How many first bytes the type check reads.
const HEAD_BYTES = 64;

const fileNotFound = () => new ApiError({ status: 404, code: 'FILE_NOT_FOUND', message: 'This file does not exist, or you cannot open it.' });

/** Size in words, like "2.4 MB", for the messages (the mock's sizeText). */
function sizeText(bytes) {
  if (bytes >= 1024 * 1024) return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const tooLarge = (size, rules) =>
  new ApiError({ status: 413, code: 'FILE_TOO_LARGE', message: `The file is ${sizeText(size)}. The limit is ${sizeText(rules.maxBytes)}.`, field: 'file' });
const wrongType = (rules) =>
  new ApiError({ status: 415, code: 'FILE_TYPE', message: rules.extensions ? `Upload a ${rules.extensions.join(', ')} file.` : 'This file cannot be uploaded.', field: 'file' });
const emptyFile = () => new ApiError({ status: 422, code: 'FILE_EMPTY', message: 'This file is empty.', field: 'file' });

/** The public fields of a file (the mock's toPublicFile; never the storage key). */
function toPublicFile(file) {
  return {
    id: String(file._id),
    name: file.name,
    mimeType: file.mimeType,
    size: file.size,
    kind: file.kind,
    status: file.status,
    uploadedAt: iso(file.createdAt),
    uploadedById: String(file.uploadedById),
  };
}

/** A File row by id (any status), or null. */
const findFile = async (fileId) => (mongoose.isValidObjectId(fileId) ? File.findById(fileId) : null);

// ---------------------------------------------------------------------------
// Access rules of the owner services
// ---------------------------------------------------------------------------

// Each check is async (user, file) => true when the user may open the file.
const accessChecks = [];

/** Adds an access rule. The services that use files call it once when they load. */
function registerFileAccess(check) {
  accessChecks.push(check);
}

/** true when this user may open this file. */
async function canOpenFile(user, file) {
  if (String(file.uploadedById) === String(user._id)) return true;
  for (const check of accessChecks) if (await check(user, file)) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Where files are used (a file in use is never deleted)
// ---------------------------------------------------------------------------

/**
 * Every place that can hold a file id. Drafts keep ids as text, live rows as ObjectIds,
 * so each check asks for both. Hand-ins (submissions) came in Phase 7.
 *
 * The checks use the plain MongoDB driver (model.collection), not Mongoose queries:
 * with strictQuery, Mongoose DROPS a condition on a path its schema does not know
 * (videoFileId exists only on the video sub-model), and a dropped condition matches
 * every document.
 */
const FILE_USES = [
  { model: Course, paths: ['thumbnailFileId'] },
  { model: Activity, paths: ['videoFileId', 'materials.fileId'] },
  { model: CourseDraft, paths: ['course.thumbnailFileId', 'activities.videoFileId', 'activities.materials.fileId'] },
  { model: TraineeResource, paths: ['fileId'] },
  { model: Resource, paths: ['fileId'] },
  { model: Submission, paths: ['fileId'] },
];

/** A filter that matches a file id stored as text or as an ObjectId, at any of these paths (plain driver). */
function fileIdFilter(fileId, paths) {
  const forms = { $in: [String(fileId), new mongoose.Types.ObjectId(String(fileId))] };
  return { $or: paths.map((path) => ({ [path]: forms })) };
}

/** true when a course (live or draft), a trainee resource, a library resource or a hand-in uses the file. */
async function isFileUsed(fileId) {
  for (const { model, paths } of FILE_USES) {
    if (await model.collection.findOne(fileIdFilter(fileId, paths), { projection: { _id: 1 } })) return true;
  }
  return false;
}

/** Deletes the bytes and marks the row deleted. */
async function destroy(file) {
  await storage.remove(file.storageKey);
  file.status = FILE_STATUS.DELETED;
  file.deletedAt = new Date();
  await file.save();
}

/**
 * Deletes the files that nothing uses any more (after a material, a resource or a
 * draft let go of them). A file trainees still see is kept until nothing uses it.
 * Never throws: a storage hiccup must not undo the change that freed the file.
 */
async function releaseFiles(fileIds, { logger = appLogger } = {}) {
  for (const fileId of new Set(fileIds.filter(Boolean).map(String))) {
    try {
      const file = await findFile(fileId);
      if (!file || file.status === FILE_STATUS.DELETED || (await isFileUsed(fileId))) continue;
      await destroy(file);
    } catch (error) {
      logger.warn({ err: error, fileId }, 'could not release a file');
    }
  }
}

// ---------------------------------------------------------------------------
// The upload
// ---------------------------------------------------------------------------

/**
 * POST /files/uploads  Body: { kind, name, size, mimeType }
 * 201: { file: { id, name, mimeType, size, kind, status: 'pending', uploadedAt, uploadedById },
 *        upload: { url, method: 'PUT', headers: { 'Content-Type' }, expiresAt } }
 * 413 FILE_TOO_LARGE   415 FILE_TYPE   422 FILE_EMPTY, VALIDATION_ERROR
 */
// Which kinds each role may upload (security audit 2026-12-15, finding M-4). A trainee uploads
// only hand-ins (kind "file", HandInForm); course videos, slides, PDFs and pictures are staff work.
const TRAINEE_UPLOAD_KINDS = new Set(['file']);

// The most bytes one person may start uploading in 24 hours (finding M-4). The B2 bucket is the free
// 10 GB one: without a budget, one account could fill it and stop every upload of the company.
const MB = 1024 * 1024;
const DAILY_UPLOAD_BYTES = { trainee: 500 * MB, staff: 5 * 1024 * MB };
const DAY_MS = 24 * 60 * 60 * 1000;

async function bytesStartedSince(userId, since) {
  const [row] = await File.aggregate([
    { $match: { uploadedById: new mongoose.Types.ObjectId(String(userId)), createdAt: { $gte: since }, status: { $ne: FILE_STATUS.DELETED } } },
    { $group: { _id: null, bytes: { $sum: '$size' } } },
  ]);
  return row?.bytes ?? 0;
}

async function startUpload(user, { kind, name, size, mimeType }, { baseUrl, now = new Date() }) {
  const isTraineeUser = user.role === ROLES.EMPLOYEE;
  if (isTraineeUser && !TRAINEE_UPLOAD_KINDS.has(kind)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'You cannot upload this kind of file.', field: 'file' });
  }
  const rules = FILE_RULES[kind];
  if (size <= 0) throw emptyFile();
  if (size > rules.maxBytes) throw tooLarge(size, rules);
  const extension = extensionOf(name);
  // Both the file ending and the browser's type must fit (an empty browser type: the ending decides), as in the mock.
  const typeOk = !rules.mimeTypes || rules.mimeTypes.includes(mimeType) || (mimeType === '' && rules.extensions?.includes(extension));
  const extensionOk = !rules.extensions || rules.extensions.includes(extension);
  if (!typeOk || !extensionOk) throw wrongType(rules);
  const budget = isTraineeUser ? DAILY_UPLOAD_BYTES.trainee : DAILY_UPLOAD_BYTES.staff;
  if ((await bytesStartedSince(user._id, new Date(now.getTime() - DAY_MS))) + size > budget) {
    throw new ApiError({ status: 429, code: 'UPLOAD_LIMIT', message: `You can upload up to ${sizeText(budget)} in 24 hours. Try again tomorrow.`, field: 'file' });
  }

  const id = new mongoose.Types.ObjectId();
  const type = mimeType || MIME_BY_EXTENSION[extension] || 'application/octet-stream';
  // The key is made from the id only: no user text in it. The ending keeps downloads readable.
  const safeEnding = /^\.[a-z0-9]{1,8}$/.test(extension) ? extension : '';
  const file = await File.create({ _id: id, storageKey: `files/${id}${safeEnding}`, name, mimeType: type, size, kind, uploadedById: user._id });
  const expiresIn = env.STORAGE_UPLOAD_URL_SECONDS;
  const url = await storage.presignUpload({ key: file.storageKey, mimeType: type, size, expiresIn, baseUrl });
  return {
    file: toPublicFile(file),
    upload: { url, method: 'PUT', headers: { 'Content-Type': type }, expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString() },
  };
}

/**
 * POST /files/uploads/:fileId/complete → 200 the file (status 'ready')
 * Only the uploader. Checks the real size and the first bytes; a bad file is deleted.
 * 404 FILE_NOT_FOUND   409 UPLOAD_MISSING (nothing arrived yet)   413   415   422 FILE_EMPTY
 */
async function completeUpload(user, fileId) {
  const file = await findFile(fileId);
  if (!file || String(file.uploadedById) !== String(user._id) || file.status === FILE_STATUS.DELETED) throw fileNotFound();
  if (file.status === FILE_STATUS.READY) return toPublicFile(file); // a repeated request: already done

  const stored = await storage.head(file.storageKey);
  if (!stored) throw new ApiError({ status: 409, code: 'UPLOAD_MISSING', message: 'The file did not arrive. Upload it again.', field: 'file' });
  const rules = FILE_RULES[file.kind];
  const refuse = async (error) => {
    await destroy(file);
    throw error;
  };
  if (stored.size === 0) await refuse(emptyFile());
  if (stored.size > rules.maxBytes) await refuse(tooLarge(stored.size, rules));
  if (!contentMatches(extensionOf(file.name), await storage.readStart(file.storageKey, HEAD_BYTES))) {
    await refuse(new ApiError({ status: 415, code: 'FILE_TYPE', message: `This file is not a real ${extensionOf(file.name)} file.`, field: 'file' }));
  }
  file.size = stored.size;
  file.status = FILE_STATUS.READY;
  file.readyAt = new Date();
  await file.save();
  return toPublicFile(file);
}

// A video player keeps asking the storage for parts of the file while it plays, with the same link.
// A 5-minute link would stop a longer video halfway, so a video link to watch lasts 4 hours (S3 signed links allow up to 7 days).
const VIDEO_WATCH_URL_SECONDS = 4 * 60 * 60;

/**
 * GET /files/:fileId/url?download=1
 * 200: { url, file, expiresAt }: a signed link that opens the file, or saves it with download=1.
 * It lasts STORAGE_DOWNLOAD_URL_SECONDS; a video to watch (not to download) lasts at least VIDEO_WATCH_URL_SECONDS.
 * 404 FILE_NOT_FOUND (also when the user may not open it)
 */
// The only types a link may open in the browser (finding M-5). The "file" kind accepts any type the
// browser names, so an uploaded HTML or SVG file would otherwise open as a web page on the storage
// address. Every other type is sent as a download, as plain bytes.
const INLINE_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime']);

async function getFileUrl(user, fileId, { download: wantsDownload = false, baseUrl }) {
  const file = await findFile(fileId);
  if (!file || file.status !== FILE_STATUS.READY || !(await canOpenFile(user, file))) throw fileNotFound();
  const inlineSafe = INLINE_TYPES.has(file.mimeType);
  const download = wantsDownload || !inlineSafe;
  const servedType = inlineSafe ? file.mimeType : 'application/octet-stream';
  const isVideoToWatch = !download && file.mimeType.startsWith('video/');
  const expiresIn = isVideoToWatch ? Math.max(env.STORAGE_DOWNLOAD_URL_SECONDS, VIDEO_WATCH_URL_SECONDS) : env.STORAGE_DOWNLOAD_URL_SECONDS;
  const url = await storage.presignDownload({ key: file.storageKey, fileName: file.name, mimeType: servedType, download, expiresIn, baseUrl });
  return { url, file: toPublicFile(file), expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString() };
}

/**
 * DELETE /files/:fileId → { id }
 * The uploader (or an admin) removes a file that nothing uses, such as an upload
 * they changed their mind about. 404   409 FILE_IN_USE
 */
async function deleteFile(user, fileId) {
  const file = await findFile(fileId);
  const mayDelete = file && (String(file.uploadedById) === String(user._id) || user.role === ROLES.ADMIN);
  if (!mayDelete || file.status === FILE_STATUS.DELETED) throw fileNotFound();
  if (await isFileUsed(file._id)) {
    throw new ApiError({ status: 409, code: 'FILE_IN_USE', message: 'This file is used by a course or a resource. Remove it there first.' });
  }
  await destroy(file);
  return { id: String(file._id) };
}

/** GET /storage/status → { connected, provider }: whether real file storage (B2) is connected. */
function getStorageStatus() {
  return { connected: storage.name === 'b2', provider: storage.name };
}

// ---------------------------------------------------------------------------
// For other services
// ---------------------------------------------------------------------------

/** { fileId: { id, name, mimeType, size, kind, uploadedAt } } of the ready files among these ids. */
async function fileInfoMap(fileIds) {
  const ids = [...new Set(fileIds.filter((id) => id && mongoose.isValidObjectId(id)).map(String))];
  if (ids.length === 0) return new Map();
  const rows = await File.find({ _id: mongoose.trusted({ $in: ids }), status: FILE_STATUS.READY }).lean();
  return new Map(rows.map((row) => [String(row._id), { id: String(row._id), name: row.name, mimeType: row.mimeType, size: row.size, kind: row.kind, uploadedAt: iso(row.createdAt) }]));
}

/**
 * 422 unless the id names a ready file of this kind that the user may attach:
 * their own upload, any file for an admin, or (allowed(file) says yes) a file the
 * place already uses. Returns the File row; null for no id.
 */
async function requireUsableFile(user, fileId, kind, { field, message, allowed = async () => false }) {
  if (!fileId) return null;
  const file = await findFile(fileId);
  const usable =
    file &&
    file.status === FILE_STATUS.READY &&
    file.kind === kind &&
    (String(file.uploadedById) === String(user._id) || user.role === ROLES.ADMIN || (await allowed(file)));
  if (!usable) throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message, field });
  return file;
}

/** A copy of a ready file under a new id, uploaded by `user` (a duplicated course gets its own files). The new id, or null. */
async function copyFile(fileId, user) {
  const file = await findFile(fileId);
  if (!file || file.status !== FILE_STATUS.READY) return null;
  const id = new mongoose.Types.ObjectId();
  const storageKey = `files/${id}${extensionOf(file.storageKey)}`;
  await storage.copy(file.storageKey, storageKey);
  await File.create({ _id: id, storageKey, name: file.name, mimeType: file.mimeType, size: file.size, kind: file.kind, status: FILE_STATUS.READY, readyAt: new Date(), uploadedById: user._id });
  return String(id);
}

module.exports = {
  toPublicFile,
  findFile,
  registerFileAccess,
  canOpenFile,
  isFileUsed,
  fileIdFilter,
  releaseFiles,
  startUpload,
  completeUpload,
  getFileUrl,
  deleteFile,
  getStorageStatus,
  fileInfoMap,
  requireUsableFile,
  copyFile,
};
