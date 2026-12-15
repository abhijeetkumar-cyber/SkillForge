/**
 * Presenters: turn database documents into the exact JSON the frontend
 * already reads from the mock services (plan Section 2: same shapes, no wrapper).
 *
 * Keeping this in one place means a field never leaks by accident: only what
 * a presenter copies leaves the server.
 */

const { INVITE_STATUS } = require('../models/enums');

const idOf = (value) => (value == null ? null : String(value._id ?? value));
const iso = (date) => (date ? new Date(date).toISOString() : null);

/** A small { id, name } of a populated user or department, or null. */
function nameRef(doc) {
  return doc && doc.name ? { id: idOf(doc), name: doc.name } : null;
}

/**
 * The logged-in user (POST /auth/login, GET /auth/me): the mock's toPublicUser().
 * Never the password hash.
 */
function toPublicUser(user) {
  return {
    id: idOf(user),
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    departmentId: idOf(user.departmentId),
    jobTitle: user.jobTitle,
    managerId: idOf(user.managerId),
    trainerId: idOf(user.trainerId),
    employeeId: user.employeeId,
    // The mock users have this field; uploads of profile pictures do not exist yet.
    avatarUrl: null,
    createdAt: iso(user.createdAt),
  };
}

/**
 * The invite on the public accept page (GET /invites/:token): the mock's toPublicInvite().
 * Expects departmentId and invitedById populated with { name }.
 */
function toPublicInvite(invite) {
  return {
    email: invite.email,
    name: invite.name,
    role: invite.role,
    jobTitle: invite.jobTitle,
    department: nameRef(invite.departmentId),
    invitedBy: nameRef(invite.invitedById),
    expiresAt: iso(invite.expiresAt),
  };
}

/**
 * One invite in the staff list (the mock's toAdminInvite()).
 * Expects departmentId, managerId, trainerId and invitedById populated with { name }.
 *
 * invitePath: the token is never stored, so the link exists only in the answer
 * of create and resend (pass `token` then). The list has invitePath: null and
 * canCopyLink: false; "Resend" makes a new link.
 */
function toStaffInvite(invite, { now = new Date(), token = null } = {}) {
  const status = invite.status === INVITE_STATUS.PENDING && invite.expiresAt <= now ? 'expired' : invite.status;
  const usable = status === INVITE_STATUS.PENDING;
  return {
    id: idOf(invite),
    name: invite.name,
    email: invite.email,
    role: invite.role,
    jobTitle: invite.jobTitle,
    department: nameRef(invite.departmentId),
    manager: nameRef(invite.managerId),
    trainer: nameRef(invite.trainerId),
    invitedBy: nameRef(invite.invitedById),
    status,
    invitePath: token ? `/invite/${token}` : null,
    createdAt: iso(invite.createdAt),
    expiresAt: iso(invite.expiresAt),
    acceptedAt: iso(invite.acceptedAt),
    resentAt: invite.resendCount > 0 ? iso(invite.lastSentAt) : null,
    resendCount: invite.resendCount ?? 0,
    emailStatus: invite.emailStatus,
    permissions: {
      canRevoke: status !== INVITE_STATUS.ACCEPTED,
      canCopyLink: Boolean(token) && usable,
      canResend: status !== INVITE_STATUS.ACCEPTED,
    },
  };
}

module.exports = { idOf, iso, nameRef, toPublicUser, toPublicInvite, toStaffInvite };
