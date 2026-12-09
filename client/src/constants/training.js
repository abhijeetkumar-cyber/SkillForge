/**
 * Values for training records. The API sends these strings, and in Phase 2
 * they become Prisma enums.
 *
 * Each group has two objects: the values (for code to compare) and the
 * labels (for the interface to show). Object.freeze() makes them read-only.
 */

/** Why a person has a course. */
export const ENROLLMENT_SOURCES = Object.freeze({
  MANDATORY: 'mandatory', // a company rule: everyone, or everyone in a department
  MANAGER: 'manager', // assigned by the person's manager or an admin
  SELF: 'self', // the person chose it
});

// The text to show for each source. [ENROLLMENT_SOURCES.SELF] becomes the key 'self'.
export const ENROLLMENT_SOURCE_LABELS = Object.freeze({
  [ENROLLMENT_SOURCES.MANDATORY]: 'Mandatory',
  [ENROLLMENT_SOURCES.MANAGER]: 'Assigned',
  [ENROLLMENT_SOURCES.SELF]: 'Self-enrolled',
});

// How far a person is with a course. The database does not store this value:
// profileService works it out from the lesson count and the completion date.
export const ENROLLMENT_STATUS = Object.freeze({
  // No lessons done yet.
  NOT_STARTED: 'not-started',
  // Some lessons done, not finished.
  IN_PROGRESS: 'in-progress',
  // The course has a completion date.
  COMPLETED: 'completed',
});

// The text to show for each enrollment status.
export const ENROLLMENT_STATUS_LABELS = Object.freeze({
  [ENROLLMENT_STATUS.NOT_STARTED]: 'Not started',
  [ENROLLMENT_STATUS.IN_PROGRESS]: 'In progress',
  [ENROLLMENT_STATUS.COMPLETED]: 'Completed',
});

// The state of a certificate. profileService works it out from the expiry date.
export const CERTIFICATE_STATUS = Object.freeze({
  // No expiry date, or more than EXPIRING_SOON_DAYS days left.
  ACTIVE: 'active',
  // Still valid, but ends within EXPIRING_SOON_DAYS days.
  EXPIRING: 'expiring',
  // The expiry date has passed.
  EXPIRED: 'expired',
});

// The text to show for each certificate status.
export const CERTIFICATE_STATUS_LABELS = Object.freeze({
  [CERTIFICATE_STATUS.ACTIVE]: 'Valid',
  [CERTIFICATE_STATUS.EXPIRING]: 'Expires soon',
  [CERTIFICATE_STATUS.EXPIRED]: 'Expired',
});

/** A certificate "expires soon" when it ends within this many days. */
export const EXPIRING_SOON_DAYS = 30;

/** Training "is due soon" when its due date is within this many days. */
export const DUE_SOON_DAYS = 7;
