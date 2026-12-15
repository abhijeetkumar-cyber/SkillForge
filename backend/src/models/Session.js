/**
 * Session: one logged-in browser (ADR-011, server-side sessions).
 *
 * At login the server makes a random token, sends it to the browser in the
 * httpOnly cookie, and stores only its SHA-256 HASH here. If someone reads the
 * database, they still cannot use the hashes as cookies.
 *
 * Logout deletes the row; the cookie then points to nothing and stops working
 * at once. Password change, reset and deactivation delete all rows of a user.
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');

const sessionSchema = new Schema(
  {
    tokenHash: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },

    // Sliding expiry: moved forward on use (SESSION_DAYS).
    expiresAt: { type: Date, required: true },
    // The hard limit, never moved (SESSION_MAX_DAYS).
    absoluteExpiresAt: { type: Date, required: true },

    lastSeenAt: { type: Date, default: Date.now },
    // For the user's "where am I logged in" view and for audits.
    ip: { type: String, default: null, maxlength: 100 },
    userAgent: { type: String, default: null, maxlength: 300 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

sessionSchema.index({ tokenHash: 1 }, { unique: true });
sessionSchema.index({ userId: 1 });
// TTL index: MongoDB deletes a session by itself once expiresAt has passed
// (a background task that runs about once a minute).
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

sessionSchema.plugin(toJSON, { hidden: ['tokenHash'] });

module.exports = model('Session', sessionSchema);
