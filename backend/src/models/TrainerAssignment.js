/**
 * TrainerAssignment: the HISTORY of which trainer looked after which trainee.
 *
 * user.trainerId holds only the current trainer (fast to read). This
 * collection keeps every assignment, so staff can see who trained a person
 * and when (Phase 3). When the trainer changes, the current row gets endedAt
 * and isCurrent: false, and a new row starts, in one transaction.
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');

const trainerAssignmentSchema = new Schema(
  {
    traineeId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    trainerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    assignedById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    // The note for the trainer (the Assign trainer dialog: 500 characters or fewer).
    instruction: { type: String, trim: true, maxlength: 500, default: '' },
    assignedAt: { type: Date, default: Date.now },
    endedAt: { type: Date, default: null },
    endedById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    isCurrent: { type: Boolean, default: true },
  },
  { timestamps: true },
);

// At most ONE current trainer per trainee. Ended rows are not in this index.
trainerAssignmentSchema.index({ traineeId: 1 }, { unique: true, partialFilterExpression: { isCurrent: true } });
trainerAssignmentSchema.index({ traineeId: 1, assignedAt: -1 }); // a trainee's history, newest first
trainerAssignmentSchema.index({ trainerId: 1, isCurrent: 1 }); // a trainer's current trainees

trainerAssignmentSchema.plugin(toJSON);

module.exports = model('TrainerAssignment', trainerAssignmentSchema);
