/**
 * QuizAttempt: one graded try of a quiz (Phase 7; the mock's quizAttempts table).
 * Every graded try counts against the quiz's attempt limit, passed or not.
 * attempt is 1, 2, 3 ...: the unique index stops two tries with the same number, so two
 * clicks at the same moment cannot both use the last try.
 * answers: the trainee's answers by question id (an option number, or text for a short answer).
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');

const quizAttemptSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    activityId: { type: Schema.Types.ObjectId, ref: 'Activity', required: true },
    attempt: { type: Number, required: true, min: 1 },
    answers: { type: Schema.Types.Mixed, default: {} },
    score: { type: Number, min: 0, max: 100, default: null }, // null: every question is a short answer
    passed: { type: Boolean, required: true },
    // The published course version the try was made on (Course.version; audit 2026-12-15). null: before the field existed.
    courseVersion: { type: Number, min: 0, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

quizAttemptSchema.index({ userId: 1, activityId: 1, attempt: 1 }, { unique: true });
quizAttemptSchema.index({ userId: 1, courseId: 1 });

quizAttemptSchema.plugin(toJSON);

module.exports = model('QuizAttempt', quizAttemptSchema);
