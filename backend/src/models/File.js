/**
 * File: one uploaded file (Phase 5). The bytes are in Backblaze B2; this row
 * holds only where they are (storageKey) and what they are.
 *
 * An upload has two steps (services/file.service.js):
 *   1. POST /api/files/uploads makes this row as "pending" and a short-lived upload URL.
 *      The browser sends the bytes straight to B2 (the API never carries the file).
 *   2. POST /api/files/uploads/:id/complete checks what arrived (size, first bytes)
 *      and marks the row "ready", or deletes the bytes and refuses the file.
 *
 * A file has no owner field: who may open it depends on what uses it (a course
 * material, a trainee resource, later a hand-in), as in the mock's registerFileAccess().
 * The uploader may always open their own file.
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');
const { FILE_KINDS, FILE_STATUS } = require('./enums');

const fileSchema = new Schema(
  {
    // The object's name in the bucket, like "files/66a…f1.pdf". Never sent to the browser.
    storageKey: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 255 }, // the original file name
    mimeType: { type: String, required: true, trim: true, maxlength: 150 },
    size: { type: Number, required: true, min: 1 }, // bytes: the declared size, then the real size after the check
    kind: { type: String, required: true, enum: Object.values(FILE_KINDS) },
    status: { type: String, enum: Object.values(FILE_STATUS), default: FILE_STATUS.PENDING },
    uploadedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    readyAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

fileSchema.index({ uploadedById: 1, status: 1 });
fileSchema.index({ uploadedById: 1, createdAt: -1 }); // the 24-hour upload budget of one person (audit 2026-12-15)
fileSchema.index({ status: 1, createdAt: 1 }); // unfinished uploads to clean up (Phase 8 job)

fileSchema.plugin(toJSON);

module.exports = model('File', fileSchema);
