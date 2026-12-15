/**
 * Request schemas of /api/files (Phase 5). The size and type rules of each kind
 * (FILE_RULES) are checked in services/file.service.js, so the messages match
 * the mock's checkFile() (413 FILE_TOO_LARGE, 415 FILE_TYPE, 422 FILE_EMPTY).
 */

const { z } = require('./common');
const { FILE_KINDS } = require('../models/enums');

/** POST /files/uploads: what the browser knows about the chosen file. */
const uploadBody = z.strictObject({
  kind: z.enum(Object.values(FILE_KINDS), { error: 'This kind of file cannot be uploaded.' }),
  name: z.string({ error: 'Choose a file.' }).trim().min(1, 'Choose a file.').max(255, 'The file name is too long. Rename the file (255 characters or fewer).'),
  size: z.number({ error: 'Choose a file.' }).int('Choose a file.').min(0, 'Choose a file.'),
  // The browser's type; it may be empty (then the file ending decides).
  mimeType: z.string().trim().max(150, 'This file type is not known.').default(''),
});

/** GET /files/:id/url?download=1 */
const fileUrlQuery = z.object({
  download: z
    .enum(['', '0', '1', 'true', 'false'])
    .catch('')
    .transform((value) => value === '1' || value === 'true'),
});

module.exports = { uploadBody, fileUrlQuery };
