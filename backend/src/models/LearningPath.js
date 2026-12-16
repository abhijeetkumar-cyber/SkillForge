/**
 * LearningPath: the ordered list of every course of one trainee (Phase 6), the
 * frontend's trainingPaths table (client/src/services/trainingPathService.js).
 *
 * The order is the order the trainee works in. Each entry says when its course opens:
 * after the course before it ('previous', the default), at once ('always'), or after
 * chosen courses ('custom'). A course assigned in another way (Add Course, a group) is
 * added at the end.
 *
 * Staff edit a DRAFT (the same fields) and publish it: publishing assigns the new courses,
 * removes courses that were never started and updates the dates of the others
 * (services/learningPath.service.js). One document per trainee; an entry is a small
 * sub-document, so the whole path reads in one query.
 *
 * optimisticConcurrency: two people saving the same path at the same moment cannot
 * overwrite each other; the second save fails and answers 409 PATH_CHANGED.
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');
const { ASSIGNMENT_PRIORITIES, UNLOCK_MODES } = require('./enums');

const MAX_ENTRIES = 60;

/** One course of the path. The entry's _id is its id; a draft entry keeps the id of its published entry. */
const entrySchema = new Schema({
  courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
  priority: { type: String, enum: ASSIGNMENT_PRIORITIES, default: 'normal' },
  startDate: { type: Date, default: null },
  dueDate: { type: Date, default: null },
  instructions: { type: String, trim: true, maxlength: 1000, default: '' },
  unlock: { type: String, enum: Object.values(UNLOCK_MODES), default: UNLOCK_MODES.PREVIOUS },
  prerequisiteCourseIds: { type: [{ type: Schema.Types.ObjectId, ref: 'Course' }], default: [] },
  // How the course came: { type: 'individual' } or { type: 'group', groupId }.
  source: {
    type: { type: String, enum: ['individual', 'group'], default: 'individual' },
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', default: null },
  },
  // A group entry that the editor changed: a later group change leaves it alone.
  customized: { type: Boolean, default: false },
  addedAt: { type: Date, default: Date.now },
});

const entriesField = {
  type: [entrySchema],
  default: [],
  validate: { validator: (entries) => entries.length <= MAX_ENTRIES, message: `A path has ${MAX_ENTRIES} courses or fewer.` },
};

const learningPathSchema = new Schema(
  {
    traineeId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    goals: { type: String, trim: true, maxlength: 2000, default: '' }, // one goal per line
    entries: entriesField,
    // The unpublished changes, or null.
    draft: {
      type: new Schema(
        {
          name: { type: String, required: true, trim: true, maxlength: 120 },
          description: { type: String, trim: true, maxlength: 1000, default: '' },
          goals: { type: String, trim: true, maxlength: 2000, default: '' },
          entries: entriesField,
          updatedAt: { type: Date, required: true },
        },
        { _id: false },
      ),
      default: null,
    },
    updatedById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true, optimisticConcurrency: true },
);

learningPathSchema.index({ traineeId: 1 }, { unique: true }); // one path per trainee
// The services read the limit from here (addPathEntries checks it: $push skips the model's validators).
learningPathSchema.statics.MAX_ENTRIES = MAX_ENTRIES;

learningPathSchema.plugin(toJSON);

module.exports = model('LearningPath', learningPathSchema);
module.exports.MAX_ENTRIES = MAX_ENTRIES;
