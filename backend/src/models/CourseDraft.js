/**
 * CourseDraft: the working copy of a course while a trainer edits it.
 *
 * The same idea as the mock's courseDrafts table: trainees always read the
 * live Course, Module and Activity rows. The course builder writes every
 * change to the draft. "Publish" checks the draft against the live models and
 * copies it in one transaction; "Discard" deletes the draft (Phase 4).
 * One draft per course.
 *
 * `course` and `activities` are Mixed (any JSON) because a draft can be
 * unfinished: a quiz with no questions yet is fine in a draft, but not live.
 * Publish runs the full checks of the live models before it copies anything.
 *
 * The draft holds the quiz answers, so only the course's editors (trainer,
 * admin) may read it. The course builder routes (Phase 4) enforce that.
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');

// A module in the draft. Existing modules keep their id, so publish can update them.
const draftModuleSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  isFinal: { type: Boolean, default: false },
});
draftModuleSchema.plugin(toJSON);

const courseDraftSchema = new Schema(
  {
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    // The edited course details (title, description, categoryId, level, durationMinutes,
    // objectives, prerequisites, tags, certificateValidMonths, thumbnailFileId).
    course: { type: Schema.Types.Mixed, default: {} },
    modules: { type: [draftModuleSchema], default: [] }, // in order
    // Full activity objects in course order; each has `type` and `moduleId`.
    activities: { type: [Schema.Types.Mixed], default: [] },
    updatedById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  // minimize: false keeps empty objects ({}) instead of removing them.
  // optimisticConcurrency: each save checks that nobody saved the draft in between (two
  // editors at the same moment). The second save fails with a VersionError instead of
  // silently overwriting the first one (Phase 4 answers 409 DRAFT_CHANGED).
  { timestamps: true, minimize: false, optimisticConcurrency: true },
);

courseDraftSchema.index({ courseId: 1 }, { unique: true });

courseDraftSchema.plugin(toJSON);

module.exports = model('CourseDraft', courseDraftSchema);
