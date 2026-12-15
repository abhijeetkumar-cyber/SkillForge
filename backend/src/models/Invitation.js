/**
 * Invitation: an offer to join SkillForge, sent by email (ADR-011).
 *
 * An invitation is NOT an account. The User is created only when the person
 * accepts the invitation and sets a password (Phase 2, in a transaction).
 *
 * Who invites (decision D14): admins invite every role; managers invite
 * trainees and trainers into their own team (managerId = the manager).
 * Those permission rules live in the invitation service (Phase 2).
 *
 * The token in the link is random; only its SHA-256 hash is stored here.
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');
const { ROLES, INVITE_STATUS, EMAIL_STATUS } = require('./enums');

const invitationSchema = new Schema(
  {
    // Who is invited, and the account details the admin or manager chose.
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    role: { type: String, required: true, enum: Object.values(ROLES) },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    jobTitle: { type: String, required: true, trim: true, maxlength: 80 },
    managerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    trainerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    invitedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },

    // SHA-256 of the token in the link. Never sent to the browser.
    tokenHash: { type: String, required: true },

    status: { type: String, enum: Object.values(INVITE_STATUS), default: INVITE_STATUS.PENDING },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date, default: null },
    acceptedUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    revokedAt: { type: Date, default: null },

    // Resend makes a new token and a new expiry date.
    resendCount: { type: Number, default: 0, min: 0 },
    lastSentAt: { type: Date, default: null },

    // What happened to the email. A failure keeps the invite (the admin can resend).
    emailStatus: { type: String, enum: Object.values(EMAIL_STATUS), default: EMAIL_STATUS.QUEUED },
    emailError: { type: String, default: null, maxlength: 500 },
  },
  { timestamps: true },
);

// The same rule as the invite form: a trainee invite names the trainee's manager.
invitationSchema.path('managerId').validate(function managerForTrainees(value) {
  return this.role !== ROLES.EMPLOYEE || value != null;
}, 'A trainee invite needs a manager.');

// Only a trainee invite can name a trainer.
invitationSchema.path('trainerId').validate(function trainerOnlyForTrainees(value) {
  return value == null || this.role === ROLES.EMPLOYEE;
}, 'Only a trainee invite can name a trainer.');

/**
 * The status to SHOW: 'pending', 'accepted', 'revoked', or 'expired' when a
 * pending invite's date has passed. The same rule as the mock's statusOf().
 * A METHOD is a function every document of this model has: invite.statusAt().
 */
invitationSchema.methods.statusAt = function statusAt(now = new Date()) {
  if (this.status === INVITE_STATUS.PENDING && this.expiresAt <= now) return 'expired';
  return this.status;
};

invitationSchema.index({ tokenHash: 1 }, { unique: true });
// At most ONE pending invite per email (409 INVITE_EXISTS backs this up in the service).
// A "partial" index only covers documents that match the filter, so accepted
// and revoked invites for the same email are allowed. The service turns an
// expired pending invite into 'revoked' before it creates a new one.
invitationSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { status: INVITE_STATUS.PENDING } });
invitationSchema.index({ invitedById: 1, createdAt: -1 }); // "my invites" for a manager
invitationSchema.index({ status: 1, createdAt: -1 }); // the admin's list

invitationSchema.plugin(toJSON, { hidden: ['tokenHash'] });

module.exports = model('Invitation', invitationSchema);
