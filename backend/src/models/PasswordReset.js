/**
 * PasswordReset: one "forgot password" link (Phase 2).
 *
 * Like sessions and invitations, only the SHA-256 hash of the token is stored.
 * A link works once (usedAt) and for one hour (expiresAt). MongoDB deletes old
 * rows by itself (TTL index).
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');

const passwordResetSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

passwordResetSchema.index({ tokenHash: 1 }, { unique: true });
passwordResetSchema.index({ userId: 1 });
passwordResetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

passwordResetSchema.plugin(toJSON, { hidden: ['tokenHash'] });

module.exports = model('PasswordReset', passwordResetSchema);
