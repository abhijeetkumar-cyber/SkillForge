/**
 * The file storage of this server (Phase 5): Backblaze B2, or the memory store
 * in development and tests (config/env.js STORAGE_PROVIDER). The rest of the code
 * uses only these functions and never knows which one runs:
 *
 *   presignUpload({ key, mimeType, size, expiresIn, baseUrl })   → a URL the browser PUTs to
 *   presignDownload({ key, fileName, mimeType, download, expiresIn, baseUrl }) → a URL to open or save
 *   head(key) → { size, contentType } | null     readStart(key, length) → Buffer
 *   remove(key)     copy(fromKey, toKey)
 */

const { env } = require('../../config/env');
const { createB2Storage } = require('./b2.provider');
const { createMemoryStorage } = require('./memory.provider');

const storage =
  env.storageProvider === 'b2'
    ? createB2Storage({ endpoint: env.B2_ENDPOINT, keyId: env.B2_KEY_ID, applicationKey: env.B2_APPLICATION_KEY, bucket: env.B2_BUCKET })
    : createMemoryStorage();

module.exports = { storage };
