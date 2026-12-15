/**
 * TraineeResource: extra material for ONE trainee (Phase 5): a PDF, a video
 * link or a web link that the trainee's manager or trainer (or an admin) adds.
 * Not the shared library and not a course lesson.
 *
 * The same fields as the mock rows (client/src/data/traineeResources.js).
 * addedAt is createdAt; editedAt is set only by an edit (the mock's updatedAt,
 * null until somebody edits the resource). openedAt: the trainee's first open.
 * A trainee cannot have two resources with the same title (case ignored).
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');
const { TRAINEE_RESOURCE_KINDS, TRAINEE_RESOURCE_CATEGORIES } = require('./enums');

const traineeResourceSchema = new Schema(
  {
    traineeId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, required: true, enum: TRAINEE_RESOURCE_KINDS },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    categoryId: { type: String, required: true, enum: TRAINEE_RESOURCE_CATEGORIES },
    fileId: { type: Schema.Types.ObjectId, ref: 'File', default: null }, // kind pdf
    url: { type: String, trim: true, maxlength: 500, default: null }, // kinds video and link
    downloadable: { type: Boolean, default: true },
    instructions: { type: String, trim: true, maxlength: 1000, default: '' },
    addedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    editedAt: { type: Date, default: null },
    openedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// Each kind needs its own content: a PDF needs a file, a link needs an address.
traineeResourceSchema.pre('validate', function checkContent() {
  if (this.kind === 'pdf' && !this.fileId) this.invalidate('fileId', 'A PDF resource needs an uploaded file.');
  if (this.kind !== 'pdf' && !/^https?:\/\/\S+$/i.test(this.url ?? '')) this.invalidate('url', 'A link needs a web address that starts with http:// or https://.');
});

traineeResourceSchema.index({ traineeId: 1, title: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
traineeResourceSchema.index({ addedById: 1 });
traineeResourceSchema.index({ fileId: 1 }, { sparse: true });

traineeResourceSchema.plugin(toJSON);

module.exports = model('TraineeResource', traineeResourceSchema);
