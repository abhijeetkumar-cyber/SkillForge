// The upload rules of each file kind (file endings, MIME types, largest size).
import { FILE_RULES } from '@/constants/courses';
// The localStorage "database": the list of stored files (name, type, size, who uploaded it).
import { loadTable, saveTable } from '@/lib/mockDb';
// wait(ms) returns a Promise that resolves after ms milliseconds (fake network time).
import { wait } from '@/lib/wait';
// The error the services throw, shaped like the API error body.
import { ApiError } from '@/services/apiError';
// Checks the session, like the auth middleware of the future API.
import { requireRequestUser } from '@/services/mockSession';

// How long this fake request takes, in milliseconds.
const LATENCY_MS = 300;

/**
 * File storage: the only part of the app that knows where uploaded files live.
 *
 * Phase 1 keeps each file in the browser's IndexedDB (a built-in database for large data):
 * the course builder materials, course thumbnails, the PDFs a manager adds to a trainee,
 * and the files a trainee hands in. localStorage is far too small for files (about 5 MB),
 * so only the list of files (the "files.v1" table) is in localStorage.
 * The files stay in this browser. Another browser does not see them, as with every Phase 1 table.
 *
 * Phase 2 (Supabase Storage):
 * - The Express API holds the Supabase service-role key. The React app never does.
 * - The buckets are private. The API checks who may see a file, then returns a signed URL.
 * - saveFile() becomes POST /api/files (multipart) and getFileUrl() becomes GET /api/files/:id/url.
 *
 * getStorageStatus() is about the shared resource library (server storage for library videos),
 * which still waits for Phase 2.
 */

// The IndexedDB database, its version and the object store that holds the file bodies.
const DB_NAME = 'skillforge-files';
const DB_VERSION = 1;
const STORE = 'files';

// The list of stored files in localStorage: one row per file, without the file body.
const FILES_TABLE = 'files.v1';
const fileRows = loadTable(FILES_TABLE, []);

// The object URLs made in this page visit, by file id, so the same file is not read twice.
const urlCache = new Map();

// The access rules of the services that own files: each is (user, fileId) => true when the user may open it.
// The course builder adds the course materials, the trainee resources add theirs, and so on.
// (Phase 2: the API checks the owner row of the file before it signs a URL.)
const accessChecks = [];

/** Add an access rule. The services that store files call it once when they load. */
export function registerFileAccess(check) {
  accessChecks.push(check);
}

/** Open (and on the first run, create) the IndexedDB database. Resolves with the database. */
function openDatabase() {
  return new Promise((resolve, reject) => {
    // indexedDB is missing in some private modes and very old browsers.
    if (typeof indexedDB === 'undefined') {
      reject(new ApiError({ status: 503, code: 'STORAGE_UNAVAILABLE', message: 'This browser cannot store files. Try another browser.' }));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    // The first open (or a new version) makes the object store, keyed by the file id.
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new ApiError({ status: 503, code: 'STORAGE_UNAVAILABLE', message: 'The file store could not be opened.' }));
  });
}

/** Run one request on the object store and resolve with its result. mode: "readonly" or "readwrite". */
async function runInStore(mode, makeRequest) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, mode);
    const request = makeRequest(transaction.objectStore(STORE));
    // The transaction (not the request) says when the data is really written.
    transaction.oncomplete = () => {
      database.close();
      resolve(request.result);
    };
    transaction.onerror = () => {
      database.close();
      // A full disk gives a QuotaExceededError: say so in plain words.
      const full = transaction.error?.name === 'QuotaExceededError';
      reject(
        new ApiError({
          status: full ? 507 : 500,
          code: full ? 'STORAGE_FULL' : 'STORAGE_ERROR',
          message: full ? 'The browser has no space left for this file.' : 'The file could not be saved. Try again.',
        }),
      );
    };
  });
}

/** The ending of a file name in lower case, like ".pdf" (empty when there is none). */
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
 * Check a file against the rules of its kind. Throws a 422 ApiError (field "file") when it does not fit.
 * Both the file ending and the browser's MIME type must match, so a renamed file is caught too.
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

/** The public fields of a stored file (what the API would send). */
function toPublicFile(row) {
  return { id: row.id, name: row.name, mimeType: row.mimeType, size: row.size, kind: row.kind, uploadedAt: row.uploadedAt, uploadedById: row.uploadedById };
}

/**
 * POST /api/files (multipart: file, kind)
 * Store one file. kind: a key of FILE_RULES (pdf, video, slides, file, thumbnail).
 * 201: { id, name, mimeType, size, kind, uploadedAt, uploadedById }
 * 401: UNAUTHENTICATED
 * 413: FILE_TOO_LARGE   415: FILE_TYPE   422: FILE_EMPTY, VALIDATION_ERROR   507: STORAGE_FULL
 */
export async function saveFile(file, kind) {
  const user = requireRequestUser();
  checkFile(file, kind);
  const row = {
    id: `fil_${crypto.randomUUID()}`,
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    size: file.size,
    kind,
    uploadedAt: new Date().toISOString(),
    uploadedById: user.id,
  };
  // A File is a Blob, which IndexedDB stores as it is (no conversion to text).
  await runInStore('readwrite', (store) => store.put(file, row.id));
  fileRows.push(row);
  saveTable(FILES_TABLE, fileRows);
  return toPublicFile(row);
}

/** The stored file row with this id, or null. Services use it to check that an id is real. */
export function findFile(fileId) {
  return fileRows.find((row) => row.id === fileId) ?? null;
}

/**
 * GET /api/files/:id/url
 * A URL the page can use in an <iframe>, <video> or download link. In Phase 1 it is an object URL
 * that points at the file in this browser; it works until the page closes.
 * 200: { url, file }   404: FILE_NOT_FOUND (the row or the stored body is missing, or the user may not open it)
 */
export async function getFileUrl(fileId) {
  const user = requireRequestUser();
  const row = findFile(fileId);
  // The uploader may open their own file; anyone else needs an owner service that says yes.
  // "Not yours to see" gives the same 404 as "does not exist".
  const allowed = row && (row.uploadedById === user.id || accessChecks.some((check) => check(user, fileId)));
  if (!allowed) throw new ApiError({ status: 404, code: 'FILE_NOT_FOUND', message: 'This file does not exist, or you cannot open it.' });
  if (!urlCache.has(fileId)) {
    const blob = await runInStore('readonly', (store) => store.get(fileId));
    if (!blob) throw new ApiError({ status: 404, code: 'FILE_NOT_FOUND', message: 'This file is not stored in this browser.' });
    urlCache.set(fileId, URL.createObjectURL(blob));
  }
  return { url: urlCache.get(fileId), file: toPublicFile(row) };
}

/**
 * Copy a stored file under a new id (a duplicated course or module gets its own files, so
 * deleting one copy never breaks the other). Services call it; it is not an API route.
 * Resolves with the new file row, or null when the file is missing.
 */
export async function copyFile(fileId, user) {
  const row = findFile(fileId);
  if (!row) return null;
  const blob = await runInStore('readonly', (store) => store.get(fileId));
  if (!blob) return null;
  const copy = { ...row, id: `fil_${crypto.randomUUID()}`, uploadedAt: new Date().toISOString(), uploadedById: user.id };
  await runInStore('readwrite', (store) => store.put(blob, copy.id));
  fileRows.push(copy);
  saveTable(FILES_TABLE, fileRows);
  return toPublicFile(copy);
}

/**
 * DELETE /api/files/:id
 * Remove a file and its body. Services call it when its owner (a material, a resource) is deleted.
 */
export async function deleteFile(fileId) {
  const index = fileRows.findIndex((row) => row.id === fileId);
  if (index === -1) return;
  await runInStore('readwrite', (store) => store.delete(fileId));
  fileRows.splice(index, 1);
  saveTable(FILES_TABLE, fileRows);
  // Free the object URL, if this page made one.
  if (urlCache.has(fileId)) {
    URL.revokeObjectURL(urlCache.get(fileId));
    urlCache.delete(fileId);
  }
}

/**
 * GET /api/storage/status
 * Server storage for the shared resource library (library videos). Phase 1 has none.
 * 200:     { connected: boolean, provider: 'supabase' | null }
 * 401:     UNAUTHENTICATED
 */
export async function getStorageStatus() {
  // Pretend the request travels over the network.
  await wait(LATENCY_MS);
  // Only logged-in users may ask. This throws a 401 ApiError when the session is not valid.
  requireRequestUser();
  // Phase 1 has no server storage, so always answer "not connected" with no provider.
  return { connected: false, provider: null };
}
