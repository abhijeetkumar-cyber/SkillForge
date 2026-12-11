/**
 * Values for invites. The API sends these strings; in Phase 2 they become a Prisma enum.
 * Object.freeze() makes the objects read-only.
 */

/** The state of an invite, as inviteService sends it. */
export const INVITE_STATUS = Object.freeze({
  // Sent, not used yet, and the link still works.
  PENDING: 'pending',
  // The person set a password: the account exists.
  ACCEPTED: 'accepted',
  // Not used before its expiry date. The service works this out from expiresAt.
  EXPIRED: 'expired',
});

// The text to show for each invite status. [INVITE_STATUS.ACCEPTED] becomes the key 'accepted'.
export const INVITE_STATUS_LABELS = Object.freeze({
  [INVITE_STATUS.PENDING]: 'Pending',
  [INVITE_STATUS.ACCEPTED]: 'Used',
  [INVITE_STATUS.EXPIRED]: 'Expired',
});

/** A new invite link works for this many days. */
export const INVITE_VALID_DAYS = 7;
