/**
 * AuditLog: a record of who changed what, and when.
 *
 * Every important change writes one row: invites, role and status changes,
 * course publishing, assignments, reviews, failed logins (from Phase 2).
 * Admins read them (Phase 3). Rows are never edited.
 *
 * Never store passwords, tokens or keys in `changes`.
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

const auditLogSchema = new Schema(
  {
    // null for actions without a logged-in user (a failed login, a script).
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorRole: { type: String, default: null },
    // A dotted name, for example 'invite.create', 'user.deactivate', 'auth.login.failed'.
    action: { type: String, required: true, trim: true, maxlength: 60 },
    // What was changed: { type: 'user', id: '...' }.
    target: {
      type: { type: String, trim: true, maxlength: 40, default: null },
      id: { type: String, trim: true, maxlength: 60, default: null },
    },
    // The changed fields, for example { before: { role: 'employee' }, after: { role: 'trainer' } }.
    changes: { type: Schema.Types.Mixed, default: null },
    ip: { type: String, default: null, maxlength: 100 },
    userAgent: { type: String, default: null, maxlength: 300 },
    at: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

// MongoDB deletes rows older than one year (TTL index).
auditLogSchema.index({ at: 1 }, { expireAfterSeconds: ONE_YEAR_SECONDS });
auditLogSchema.index({ actorId: 1, at: -1 });
auditLogSchema.index({ 'target.type': 1, 'target.id': 1, at: -1 });
auditLogSchema.index({ action: 1, at: -1 });

auditLogSchema.plugin(toJSON);

module.exports = model('AuditLog', auditLogSchema);
