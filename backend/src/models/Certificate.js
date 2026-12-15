/**
 * Certificate: one per completed course assignment (Phase 7; client/src/data/certificates.js).
 * It is made in the same transaction that completes the enrollment. expiresAt is the
 * completion date plus the course's certificateValidMonths, or null (it never expires).
 * The status (active, expiring, expired) is worked out from expiresAt, never stored.
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');

const certificateSchema = new Schema(
  {
    enrollmentId: { type: Schema.Types.ObjectId, ref: 'Enrollment', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    issuedAt: { type: Date, required: true },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true },
);

certificateSchema.index({ enrollmentId: 1 }, { unique: true }); // one certificate per completed assignment
certificateSchema.index({ userId: 1, issuedAt: -1 });

certificateSchema.plugin(toJSON);

module.exports = model('Certificate', certificateSchema);
