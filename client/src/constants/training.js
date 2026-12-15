/**
 * Values for training records. The API sends these strings; the backend
 * keeps the same values in models/enums.js.
 *
 * Each group has two objects: the values (for code to compare) and the
 * labels (for the interface to show). Object.freeze() makes them read-only.
 */

/** Why a person has a course. */
export const ENROLLMENT_SOURCES = Object.freeze({
  MANDATORY: 'mandatory', // a company rule: everyone, or everyone in a department
  MANAGER: 'manager', // assigned by the person's manager
  TRAINER: 'trainer', // assigned by the person's trainer
  ADMIN: 'admin', // assigned by an admin
  GROUP: 'group', // assigned to a group the person is in
  // Kept only so old saved rows still show a label. Nobody can enroll themselves any more:
  // every course is assigned (see enrollmentService.assignCourse).
  SELF: 'self',
});

// The text to show for each source. [ENROLLMENT_SOURCES.SELF] becomes the key 'self'.
export const ENROLLMENT_SOURCE_LABELS = Object.freeze({
  [ENROLLMENT_SOURCES.MANDATORY]: 'Mandatory',
  [ENROLLMENT_SOURCES.MANAGER]: 'Assigned',
  [ENROLLMENT_SOURCES.TRAINER]: 'Assigned',
  [ENROLLMENT_SOURCES.ADMIN]: 'Assigned',
  [ENROLLMENT_SOURCES.GROUP]: 'Group',
  [ENROLLMENT_SOURCES.SELF]: 'Self-enrolled',
});

/** The text a learner sees on a course that nobody assigned to them (browse only). */
export const ASSIGN_REQUEST_TEXT = 'Ask your trainer or manager to assign this course';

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

/** A trainee with an open course and no activity for this many days is falling behind. */
export const FALLING_BEHIND_IDLE_DAYS = 14;

/** How a trainee is doing overall (supervisionService works it out; the database does not store it). */
export const LEARNER_STATUS = Object.freeze({
  // An open course is overdue, or no activity for FALLING_BEHIND_IDLE_DAYS days.
  FALLING_BEHIND: 'falling-behind',
  // Open courses and recent activity.
  LEARNING: 'learning',
  // Open courses, none started yet (and not idle long enough to be behind).
  NOT_STARTED: 'not-started',
  // Every assigned course is completed.
  COMPLETED: 'completed',
  // No courses assigned.
  NO_COURSES: 'no-courses',
});

// The text to show for each learner status.
export const LEARNER_STATUS_LABELS = Object.freeze({
  [LEARNER_STATUS.FALLING_BEHIND]: 'Falling behind',
  [LEARNER_STATUS.LEARNING]: 'Actively learning',
  [LEARNER_STATUS.NOT_STARTED]: 'Not started',
  [LEARNER_STATUS.COMPLETED]: 'All completed',
  [LEARNER_STATUS.NO_COURSES]: 'No courses',
});
