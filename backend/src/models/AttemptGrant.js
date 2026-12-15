/**
 * AttemptGrant: one extra try that staff gave a trainee for an assessment (Phase 7; the
 * mock's attemptGrants table). Each grant adds one try to an assessment with a limit.
 * Who may give one: an admin, the trainee's manager or trainer, or the trainer of the course.
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');

const attemptGrantSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true }, // the trainee
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    activityId: { type: Schema.Types.ObjectId, ref: 'Activity', required: true },
    grantedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    note: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { timestamps: { createdAt: 'grantedAt', updatedAt: false } },
);

attemptGrantSchema.index({ userId: 1, activityId: 1 });
attemptGrantSchema.index({ grantedById: 1 }); // the delete rule of a user

attemptGrantSchema.plugin(toJSON);

module.exports = model('AttemptGrant', attemptGrantSchema);
