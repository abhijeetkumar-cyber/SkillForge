/**
 * Course: the LIVE details of one course: what trainees see after publishing.
 *
 * The same fields as the frontend's courses table (client/src/data/courses.js).
 * While a trainer edits a course, the changes go to its CourseDraft; "Publish"
 * copies the draft here (Phase 4). The course's modules and activities are in
 * their own collections (Module, Activity), each row with this course's id.
 *
 * The model checks types, lists and maximum lengths. The stricter input rules
 * of the course form (for example a description of 20 or more characters) are
 * in the validators (Phase 4), as the frontend's zod schemas are.
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');
const { COURSE_STATUS, COURSE_LEVELS, COURSE_CATEGORIES, LIMITS } = require('./enums');

const courseSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    categoryId: { type: String, required: true, enum: COURSE_CATEGORIES },
    level: { type: String, enum: COURSE_LEVELS, default: 'beginner' },
    durationMinutes: { type: Number, min: 0, max: 6000, default: 0 },
    // "You will be able to ..." sentences, one per line in the form.
    // One line of the form per objective; the form allows 2000 characters in all, so one line may be that long.
    objectives: { type: [{ type: String, trim: true, maxlength: 2000 }], default: [] },
    prerequisites: { type: String, trim: true, maxlength: 1000, default: '' },
    tags: {
      type: [{ type: String, trim: true, maxlength: LIMITS.MAX_TAG_LENGTH }],
      default: [],
      validate: { validator: (tags) => tags.length <= LIMITS.MAX_COURSE_TAGS, message: 'A course has 10 tags or fewer.' },
    },
    // How long the certificate is valid; null = it never expires.
    certificateValidMonths: { type: Number, min: 1, max: 60, default: null },
    // The cover picture: a file in B2 (the File model, Phase 5).
    thumbnailFileId: { type: Schema.Types.ObjectId, ref: 'File', default: null },

    // The user who teaches and edits the course (a trainer or an admin).
    trainerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdById: { type: Schema.Types.ObjectId, ref: 'User', default: null },

    status: { type: String, enum: Object.values(COURSE_STATUS), default: COURSE_STATUS.DRAFT },
    // The number of activities. Progress = completed activities / lessonCount. Set at publish.
    lessonCount: { type: Number, min: 0, default: 0 },
    publishedAt: { type: Date, default: null }, // the first publish
    lastPublishedAt: { type: Date, default: null }, // the newest publish (Phase 4)
    archivedAt: { type: Date, default: null },
    // Security audit 2026-12-15 (data integrity): who changed the course and which published version
    // is live. version counts the publishes (0 = never published); quiz tries and hand-ins keep the
    // version they were made on, so a later edit cannot mix old answers with new questions unseen.
    // Older courses have no value: courseVersionOf() reads them as 1 when published, else 0.
    version: { type: Number, min: 0, default: 0 },
    lastPublishedById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

// No two courses with the same title, whatever the capitals (the mock's "no duplicate titles").
courseSchema.index({ title: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
courseSchema.index({ status: 1, categoryId: 1 }); // the catalogue
courseSchema.index({ trainerId: 1, status: 1 }); // a trainer's courses

courseSchema.plugin(toJSON);

module.exports = model('Course', courseSchema);
