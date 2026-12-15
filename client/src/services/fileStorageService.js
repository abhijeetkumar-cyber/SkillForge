// The upload rules of each file kind (file endings, MIME types, largest size).
import { FILE_RULES } from '@/constants/courses';
// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';
// The error the services throw, shaped like the API error body.
import { ApiError } from '@/services/apiError';

/**
 * File storage through the API (Phase 9; backend Phase 5, ADR-010).
 *
 * The browser never sends a file through the API. An upload has three steps:
 *   1. POST /api/files/uploads { kind, name, size, mimeType }  → a "pending" file and a signed upload link
 *   2. PUT the bytes straight to that link (Backblaze B2, or the API's memory storage in development)
 *   3. POST /api/files/uploads/:id/complete                     → the server checks the real size and the
 *                                                                  first bytes; the file is "ready"
 * A file opens only through a short signed link (GET /api/files/:id/url), for the people that the
 * record using the file allows (the server decides; the browser keeps no access rules).
 * The B2 keys stay on the server: the browser only sees links that expire.
 */

/** A file ending like ".pdf", in lower case, or ''. */
function extensionOf(name) {
  const dot = name.lastIndexOf('.');
  return dot === -1 ? '' : name.slice(dot).toLowerCase();
}

/** Size in words, like "2.4 MB", for the error messages. */
function sizeText(bytes) {
  if (bytes >= 1024 * 1024) return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Check a file against the rules of its kind before the upload starts (the server checks again).
 * Throws a 422/413/415 ApiError (field "file") when it does not fit, with the server's messages.
 */
export function checkFile(file, kind) {
  const rules = FILE_RULES[kind];
  if (!rules) throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'This kind of file cannot be uploaded.', field: 'file' });
  if (!file || typeof file.size !== 'number') {
    throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Choose a file.', field: 'file' });
  }
  if (file.size === 0) throw new ApiError({ status: 422, code: 'FILE_EMPTY', message: 'This file is empty.', field: 'file' });
  if (file.size > rules.maxBytes) {
    throw new ApiError({ status: 413, code: 'FILE_TOO_LARGE', message: `The file is ${sizeText(file.size)}. The limit is ${sizeText(rules.maxBytes)}.`, field: 'file' });
  }
  const extension = extensionOf(file.name ?? '');
  const typeOk = !rules.mimeTypes || rules.mimeTypes.includes(file.type) || (file.type === '' && rules.extensions?.includes(extension));
  const extensionOk = !rules.extensions || rules.extensions.includes(extension);
  if (!typeOk || !extensionOk) {
    throw new ApiError({ status: 415, code: 'FILE_TYPE', message: `Upload a ${rules.extensions.join(', ')} file.`, field: 'file' });
  }
}

/** An error of the upload steps, with the field "file" so the form shows it under the file input. */
function asFileError(error) {
  if (error instanceof ApiError) return new ApiError({ status: error.status, code: error.code, message: error.message, field: error.field ?? 'file' });
  return new ApiError({ status: 0, code: 'UPLOAD_FAILED', message: 'The upload did not finish. Check your connection and try again.', field: 'file' });
}

/**
 * Upload one file. kind: a key of FILE_RULES (pdf, video, slides, file, thumbnail).
 * Resolves with the ready file: { id, name, mimeType, size, kind, status, uploadedAt, uploadedById }.
 * The id goes into the form that uses the file (fileId, videoFileId, thumbnail).
 * Errors: 413 FILE_TOO_LARGE, 415 FILE_TYPE, 422 FILE_EMPTY / VALIDATION_ERROR, UPLOAD_FAILED.
 */
export async function saveFile(file, kind) {
  checkFile(file, kind);
  try {
    // 1. Ask for a signed upload link.
    const { file: pending, upload } = await api.post('/files/uploads', { kind, name: file.name, size: file.size, mimeType: file.type ?? '' });
    // 2. Send the bytes straight to the storage. The link accepts only this type and this size.
    const response = await fetch(upload.url, { method: upload.method ?? 'PUT', headers: upload.headers ?? {}, body: file, credentials: 'same-origin' });
    if (!response.ok) throw new Error(`storage answered ${response.status}`);
    // 3. The server checks the real size and the first bytes.
    return await api.post(`/files/uploads/${pending.id}/complete`);
  } catch (error) {
    throw asFileError(error);
  }
}

/**
 * GET /api/files/:id/url?download=true
 * A short signed link the page can use in an <iframe>, <video> or download link.
 * 200: { url, file, expiresAt }   404: FILE_NOT_FOUND (also when the user may not open the file)
 * The link expires after STORAGE_DOWNLOAD_URL_SECONDS (5 minutes by default; a video to watch: 4 hours).
 * Viewers use SIGNED_LINK_QUERY and thumbnails PICTURE_LINK_QUERY (lib/queryClient) so an expired link is never shown.
 */
export async function getFileUrl(fileId, { download = false } = {}) {
  return api.get(`/files/${encodeURIComponent(fileId)}/url`, { query: download ? { download: 'true' } : undefined });
}

/**
 * Save a stored file on this computer: ask for a fresh download link (download=true, so the storage answers
 * "Content-Disposition: attachment"), then open it. The browser saves the file and stays on the page.
 * An <a download> attribute would not work: browsers ignore it for links to another origin, such as B2.
 */
export async function downloadFile(fileId) {
  const { url } = await getFileUrl(fileId, { download: true });
  window.location.assign(url);
}

/**
 * DELETE /api/files/:id
 * Remove an upload that nothing uses (for example a file chosen and then replaced in a form).
 * The server refuses a file in use (409 FILE_IN_USE); records release their own files.
 */
export async function deleteFile(fileId) {
  return api.delete(`/files/${encodeURIComponent(fileId)}`);
}

/**
 * GET /api/storage/status
 * 200: { connected, provider: 'b2' | 'memory' }
 */
export async function getStorageStatus() {
  return api.get('/storage/status');
}

