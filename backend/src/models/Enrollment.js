/**
 * Enrollment: one course given to one trainee (Phase 6). The frontend's enrollments table
 * (client/src/data/enrollments.js, made by services/enrollmentRows.js).
 *
 * Nobody enrolls themselves: a manager, a trainer, an admin, a group assignment or a
 * learning path gives the course. One row per trainee and course (the unique index):
 * a course is never assigned twice, also when two people click "Assign" at the same moment.
 *
 * The status ("not started", "in progress", "completed") is not stored: it is worked out
 * from completedLessonCount and completedAt (services/enrollmentView.js). The progress
 * fields are written only by services/progress.service.js (syncEnrollment, Phase 7).
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');
const { ENROLLMENT_SOURCES, ASSIGNMENT_PRIORITIES } = require('./enums');

const enrollmentSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true }, // the trainee
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    source: { type: String, required: true, enum: Object.values(ENROLLMENT_SOURCES) },
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', default: null }, // the group assignment that made it
    assignedById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    assignedAt: { type: Date, required: true },
    startDate: { type: Date, default: null }, // the start of that day in APP_TIMEZONE
    dueDate: { type: Date, default: null }, // the end of that day in APP_TIMEZONE
    priority: { type: String, enum: ASSIGNMENT_PRIORITIES, default: 'normal' },
    instructions: { type: String, trim: true, maxlength: 1000, default: '' },
    // Progress (Phase 7): a summary of the trainee's ActivityProgress rows, kept by syncEnrollment().
    completedLessonCount: { type: Number, min: 0, default: 0 },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    lastActivityAt: { type: Date, default: null },
    quizScore: { type: Number, min: 0, max: 100, default: null },
    awaitingReview: { type: Boolean, default: false },
  },
  { timestamps: true },
);

enrollmentSchema.index({ userId: 1, courseId: 1 }, { unique: true }); // never twice
enrollmentSchema.index({ courseId: 1 }); // who has a course
enrollmentSchema.index({ groupId: 1 }, { partialFilterExpression: { groupId: { $type: 'objectId' } } }); // a group's courses
enrollmentSchema.index({ assignedById: 1 }); // the delete rule of a user
// The hourly reminder job: open enrollments due before a date (audit 2026-12-15; it scanned every enrollment).
enrollmentSchema.index({ completedAt: 1, dueDate: 1 });

enrollmentSchema.plugin(toJSON);

module.exports = model('Enrollment', enrollmentSchema);
