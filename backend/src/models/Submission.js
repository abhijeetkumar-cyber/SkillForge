/**
 * Submission: work a trainee hands in for a trainer to review (Phase 7; the mock's
 * submissions table, client/src/data/submissions.js): an assignment, a practical task,
 * or a quiz with short-answer questions.
 *
 * The work counts as done for the order of the course at once (the trainee goes on), but
 * the course is completed only when every piece of work passed. Returned work opens again.
 *
 * snapshot: a copy of the task as it was at hand-in. The trainer may edit the activity
 * later; the review and the history still show what the trainee answered.
 * attempt is 1, 2, 3 ... per trainee and activity (unique: two clicks never make two rows
 * with the same number).
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');
const { REVIEW_STATUS, ACTIVITY_TYPES, HAND_IN_LIMITS } = require('./enums');

const shortQuestionSchema = new Schema(
  {
    id: { type: String, required: true },
    text: { type: String, default: '' },
    guidance: { type: String, default: '' },
  },
  { _id: false, id: false },
);

const submissionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true }, // the trainee
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    activityId: { type: Schema.Types.ObjectId, ref: 'Activity', required: true },
    activityType: { type: String, required: true, enum: Object.values(ACTIVITY_TYPES) },
    attempt: { type: Number, required: true, min: 1 },
    // The published course version the hand-in was made on (Course.version; audit 2026-12-15). null: older rows.
    courseVersion: { type: Number, min: 0, default: null },
    text: { type: String, maxlength: HAND_IN_LIMITS.TEXT, default: null },
    link: { type: String, maxlength: HAND_IN_LIMITS.LINK, default: null },
    fileId: { type: Schema.Types.ObjectId, ref: 'File', default: null },
    // A quiz: the short answers by question id.
    answers: { type: Schema.Types.Mixed, default: null },
    // A quiz: the score of the questions marked at once (null when every question is a short answer).
    autoScore: { type: Number, min: 0, max: 100, default: null },
    maxMarks: { type: Number, required: true, min: 0 },
    snapshot: {
      title: { type: String, default: '' },
      prompt: { type: String, default: null },
      instructions: { type: String, default: '' },
      checklist: { type: [String], default: [] },
      passPercent: { type: Number, default: null },
      questionCount: { type: Number, default: 0 },
      shortQuestions: { type: [shortQuestionSchema], default: [] },
    },
    status: { type: String, enum: Object.values(REVIEW_STATUS), default: REVIEW_STATUS.PENDING },
    marks: { type: Number, min: 0, default: null },
    feedback: { type: String, maxlength: HAND_IN_LIMITS.FEEDBACK, default: null },
    reviewedById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    submittedAt: { type: Date, required: true },
  },
  { timestamps: true },
);

submissionSchema.index({ userId: 1, activityId: 1, attempt: 1 }, { unique: true });
submissionSchema.index({ status: 1, courseId: 1 }); // a trainer's review queue
submissionSchema.index({ status: 1, submittedAt: 1 }); // the review queue in order (audit 2026-12-15)
submissionSchema.index({ userId: 1, submittedAt: -1 }); // a trainee's own hand-ins
submissionSchema.index({ reviewedById: 1 }, { partialFilterExpression: { reviewedById: { $type: 'objectId' } } }); // the delete rule of a user
submissionSchema.index({ fileId: 1 }, { partialFilterExpression: { fileId: { $type: 'objectId' } } }); // "is this file used?"

submissionSchema.plugin(toJSON);

module.exports = model('Submission', submissionSchema);
