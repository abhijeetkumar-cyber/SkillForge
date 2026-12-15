/**
 * Resource: one item of the shared learning library (Phase 5): a link to
 * another website, picked by the learning team or added by staff.
 *
 * The same fields as the mock rows (client/src/data/resources.js). An uploaded
 * library video (source "upload") is a resource type in the frontend, but the
 * mock has no upload form for it, so the API adds links only; fileId stays null.
 *
 * departmentIds: [] = the whole company; otherwise those departments see it
 * (resource.service.js canViewResource()).
 * urlKey: the link written one way (utils/links.js normalizeLink), unique, so the
 * same page cannot be added twice under two spellings (409 RESOURCE_LINK_EXISTS).
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');
const { RESOURCE_TYPES, RESOURCE_SOURCES, RESOURCE_STATUS, RESOURCE_TOPICS } = require('./enums');

const resourceSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 300, default: '' },
    resourceType: { type: String, required: true, enum: Object.values(RESOURCE_TYPES) },
    source: { type: String, enum: Object.values(RESOURCE_SOURCES), default: RESOURCE_SOURCES.LINK },
    url: { type: String, trim: true, maxlength: 2000, default: null },
    urlKey: { type: String, default: null },
    provider: { type: String, trim: true, maxlength: 120, default: null },
    topicId: { type: String, required: true, enum: RESOURCE_TOPICS },
    departmentIds: { type: [{ type: Schema.Types.ObjectId, ref: 'Department' }], default: [] },
    fileId: { type: Schema.Types.ObjectId, ref: 'File', default: null },
    status: { type: String, enum: Object.values(RESOURCE_STATUS), default: RESOURCE_STATUS.PUBLISHED },
    version: { type: Number, min: 1, default: 1 },
    uploadedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

// One resource per link. Partial: rows without a link (a future upload) do not clash.
resourceSchema.index({ urlKey: 1 }, { unique: true, partialFilterExpression: { urlKey: { $type: 'string' } } });
resourceSchema.index({ status: 1, topicId: 1 });
resourceSchema.index({ departmentIds: 1 });

resourceSchema.plugin(toJSON);

module.exports = model('Resource', resourceSchema);
