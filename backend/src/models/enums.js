/**
 * The fixed lists of values the models accept (an "enum" is a closed list).
 *
 * The backend keeps its OWN copy of these lists (ADR-011, decision 5). They
 * match the frontend's constants (client/src/constants/*.js) value for value,
 * so the data the API returns is what the pages already expect. If you change
 * a list here, change the frontend constant too.
 *
 * Object.freeze: nobody can change a list while the server runs.
 */

// client/src/constants/roles.js. 'employee' is shown as "Trainee" in the UI.
const ROLES = Object.freeze({ EMPLOYEE: 'employee', MANAGER: 'manager', TRAINER: 'trainer', ADMIN: 'admin' });

// The names people see (client/src/constants/roles.js ROLE_LABELS). Used in emails.
const ROLE_LABELS = Object.freeze({ employee: 'Trainee', manager: 'Manager', trainer: 'Trainer', admin: 'Admin' });

// A user account is active or deactivated (adminUserService).
const USER_STATUS = Object.freeze({ ACTIVE: 'active', DEACTIVATED: 'deactivated' });

// Stored invite states. "expired" is not stored: it is worked out from expiresAt
// (see Invitation.statusAt), as the mock does. "revoked" = cancelled by staff.
const INVITE_STATUS = Object.freeze({ PENDING: 'pending', ACCEPTED: 'accepted', REVOKED: 'revoked' });

// A group of trainees (Phase 3): archived groups keep their history and can be restored.
const GROUP_STATUS = Object.freeze({ ACTIVE: 'active', ARCHIVED: 'archived' });

// What happened to the invitation email (ADR-011: email after the database change).
const EMAIL_STATUS = Object.freeze({ QUEUED: 'queued', SENT: 'sent', FAILED: 'failed' });

// client/src/constants/courses.js
const COURSE_STATUS = Object.freeze({ DRAFT: 'draft', PUBLISHED: 'published', ARCHIVED: 'archived' });
const COURSE_LEVELS = Object.freeze(['beginner', 'intermediate', 'advanced']);
// The labels the pages show (constants/courses.js COURSE_LEVEL_LABELS).
const COURSE_LEVEL_LABELS = Object.freeze({ beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' });

// client/src/constants/resources.js RESOURCE_TOPICS: the course categories.
const COURSE_CATEGORIES = Object.freeze([
  'hr-policies',
  'software-engineering',
  'ai-data',
  'security',
  'leadership',
  'sales',
  'finance-operations',
]);

// client/src/constants/learning.js
// The labels of the categories (constants/resources.js RESOURCE_TOPIC_LABELS: courses use the resource topics).
const COURSE_CATEGORY_LABELS = Object.freeze({
  'hr-policies': 'HR and company policies',
  'software-engineering': 'Software engineering',
  'ai-data': 'AI and data',
  security: 'Security and compliance',
  leadership: 'Leadership and management',
  sales: 'Sales and customer skills',
  'finance-operations': 'Finance and operations',
});

const ACTIVITY_TYPES = Object.freeze({ LESSON: 'lesson', VIDEO: 'video', QUIZ: 'quiz', ASSIGNMENT: 'assignment', PRACTICAL: 'practical' });
// The types that are assessments (marked work); lessons and videos are not (constants/learning.js ASSESSMENT_TYPES).
const ASSESSMENT_TYPES = Object.freeze([ACTIVITY_TYPES.QUIZ, ACTIVITY_TYPES.ASSIGNMENT, ACTIVITY_TYPES.PRACTICAL]);
// The default pass mark of a quiz (constants/learning.js QUIZ_PASS_PERCENT).
const QUIZ_PASS_PERCENT = 70;

// client/src/constants/courses.js
const MATERIAL_KINDS = Object.freeze({
  PDF: 'pdf',
  VIDEO: 'video',
  SLIDES: 'slides',
  FILE: 'file',
  LINK: 'link',
  VIDEO_LINK: 'video-link',
  NOTE: 'note',
});
const QUESTION_KINDS = Object.freeze({ MULTIPLE_CHOICE: 'multiple-choice', TRUE_FALSE: 'true-false', SHORT_ANSWER: 'short-answer' });
const SUBMISSION_FORMATS = Object.freeze({ TEXT: 'text', FILE: 'file', LINK: 'link' });

// ---------- Files (Phase 5) ----------

// The kinds of uploaded file: the four file material kinds, plus a course picture.
// client/src/constants/courses.js FILE_RULES keys.
const FILE_KINDS = Object.freeze({ PDF: 'pdf', VIDEO: 'video', SLIDES: 'slides', FILE: 'file', THUMBNAIL: 'thumbnail' });
const MB = 1024 * 1024;
// The upload rules of each kind (client/src/constants/courses.js FILE_RULES): file endings,
// MIME types, the largest size. null = any. The backend also checks the first bytes (utils/fileType.js).
const FILE_RULES = Object.freeze({
  pdf: { extensions: ['.pdf'], mimeTypes: ['application/pdf'], maxBytes: 25 * MB },
  video: { extensions: ['.mp4', '.webm', '.mov'], mimeTypes: ['video/mp4', 'video/webm', 'video/quicktime'], maxBytes: 200 * MB },
  slides: {
    extensions: ['.pdf', '.pptx', '.ppt', '.key', '.odp'],
    mimeTypes: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.ms-powerpoint',
      'application/vnd.apple.keynote',
      'application/vnd.oasis.opendocument.presentation',
    ],
    maxBytes: 50 * MB,
  },
  file: { extensions: null, mimeTypes: null, maxBytes: 50 * MB },
  thumbnail: { extensions: ['.png', '.jpg', '.jpeg', '.webp'], mimeTypes: ['image/png', 'image/jpeg', 'image/webp'], maxBytes: 2 * MB },
});
// pending: the upload URL was made, the bytes may not have arrived. ready: checked, usable. deleted: gone from storage.
const FILE_STATUS = Object.freeze({ PENDING: 'pending', READY: 'ready', DELETED: 'deleted' });

// ---------- The resource library (Phase 5; client/src/constants/resources.js) ----------

const RESOURCE_TYPES = Object.freeze({ VIDEO_COURSE: 'video-course', ONLINE_COURSE: 'online-course', DOCUMENTATION: 'documentation', ARTICLE: 'article', VIDEO: 'video' });
// The types that can be added as a link (every type except an uploaded video).
const LINK_RESOURCE_TYPES = Object.freeze(['video-course', 'online-course', 'documentation', 'article']);
const RESOURCE_SOURCES = Object.freeze({ LINK: 'link', UPLOAD: 'upload' });
const RESOURCE_STATUS = Object.freeze({ DRAFT: 'draft', PUBLISHED: 'published', ARCHIVED: 'archived' });
// The resource topics are the course categories (the same ids and labels).
const RESOURCE_TOPICS = COURSE_CATEGORIES;

// ---------- Resources for one trainee (Phase 5; constants/courses.js, schemas/traineeResourceSchemas.js) ----------

const TRAINEE_RESOURCE_KIND_LABELS = Object.freeze({ pdf: 'PDF file', video: 'Video link', link: 'External link' });
const TRAINEE_RESOURCE_KINDS = Object.freeze(Object.keys(TRAINEE_RESOURCE_KIND_LABELS));
const TRAINEE_RESOURCE_CATEGORY_LABELS = Object.freeze({
  reference: 'Reference document',
  policy: 'Policy',
  guide: 'How-to guide',
  reading: 'Extra reading',
  template: 'Template',
});
const TRAINEE_RESOURCE_CATEGORIES = Object.freeze(Object.keys(TRAINEE_RESOURCE_CATEGORY_LABELS));

// Course assignments (Phase 6): the frontend's constants/training.js and constants/courses.js.
// Why a trainee has a course. 'mandatory' and 'self' stay for old rows: nobody enrolls themselves.
const ENROLLMENT_SOURCES = Object.freeze({ MANDATORY: 'mandatory', MANAGER: 'manager', TRAINER: 'trainer', ADMIN: 'admin', GROUP: 'group', SELF: 'self' });
const ENROLLMENT_SOURCE_LABELS = Object.freeze({ mandatory: 'Mandatory', manager: 'Assigned', trainer: 'Assigned', admin: 'Assigned', group: 'Group', self: 'Self-enrolled' });
// How far a trainee is. Never stored: worked out from the lesson count and the completion date.
const ENROLLMENT_STATUS = Object.freeze({ NOT_STARTED: 'not-started', IN_PROGRESS: 'in-progress', COMPLETED: 'completed' });
const ASSIGNMENT_PRIORITIES = Object.freeze(['low', 'normal', 'high']);
// Training is "due soon" within this many days (constants/training.js DUE_SOON_DAYS).
const DUE_SOON_DAYS = 7;
// How a course in a learning path opens: after the course before it, at once, or after chosen courses.
const UNLOCK_MODES = Object.freeze({ PREVIOUS: 'previous', ALWAYS: 'always', CUSTOM: 'custom' });

// ---------- Learning and reviews (Phase 7; client/src/constants/learning.js, courses.js, training.js) ----------

// The name of each activity type (constants/learning.js ACTIVITY_TYPE_LABELS).
const ACTIVITY_TYPE_LABELS = Object.freeze({ lesson: 'Lesson', video: 'Video', quiz: 'Quiz', assignment: 'Assignment', practical: 'Practical task' });
// XP for each activity type, and the extra XP of a perfect quiz.
const ACTIVITY_XP = Object.freeze({ lesson: 50, video: 60, quiz: 100, assignment: 150, practical: 150 });
const PERFECT_QUIZ_BONUS_XP = 50;
// The types a trainer reviews by hand (a quiz too, when it has short-answer questions).
const REVIEWED_TYPES = Object.freeze([ACTIVITY_TYPES.ASSIGNMENT, ACTIVITY_TYPES.PRACTICAL]);
// Where one activity is for the learner (worked out, never stored).
const ACTIVITY_STATUS = Object.freeze({ COMPLETED: 'completed', CURRENT: 'current', LOCKED: 'locked' });
// The completion checks. The mock's values: short so a demo is quick (constants/learning.js).
const MIN_READING_SECONDS = 8; // a lesson (or a video link) is open at least this long
const VIDEO_WATCH_RATIO = 0.9; // an uploaded video: the server counted at least 90% of it
const ASSIGNMENT_MIN_CHARACTERS = 120; // the shortest written answer
const SHORT_ANSWER_MIN_CHARACTERS = 10; // the shortest short answer of a quiz
// Small grace for timer rounding between the browser and the server (milliseconds).
const TIMER_TOLERANCE_MS = 400;
// Video heartbeats (decision 2026-12-13, plan S5): the player sends a beat about every 5 seconds
// while it plays; one beat adds the time since the last beat, but never more than this.
const VIDEO_BEAT_MAX_SECONDS = 10;
// The five learner levels: a level opens when this part of the course is done.
const GAME_STAGES = Object.freeze([
  Object.freeze({ id: 'beginner', name: 'Beginner', level: 1, fromPercent: 0 }),
  Object.freeze({ id: 'explorer', name: 'Explorer', level: 2, fromPercent: 20 }),
  Object.freeze({ id: 'skilled', name: 'Skilled', level: 3, fromPercent: 40 }),
  Object.freeze({ id: 'expert', name: 'Expert', level: 4, fromPercent: 60 }),
  Object.freeze({ id: 'master', name: 'Master', level: 5, fromPercent: 80 }),
]);
// The review state of handed-in work (constants/courses.js REVIEW_STATUS).
const REVIEW_STATUS = Object.freeze({ PENDING: 'pending', PASSED: 'passed', RETURNED: 'returned' });
// Certificates (constants/training.js): worked out from expiresAt, never stored.
const CERTIFICATE_STATUS = Object.freeze({ ACTIVE: 'active', EXPIRING: 'expiring', EXPIRED: 'expired' });
const EXPIRING_SOON_DAYS = 30;
// Limits of the hand-in and quiz forms (components/learn/HandInForm.jsx, QuizForm.jsx).
const HAND_IN_LIMITS = Object.freeze({ TEXT: 5000, LINK: 500, SHORT_ANSWER: 2000, NOTE: 300, FEEDBACK: 2000 });

// ---------- Supervision, reports, notifications and daily jobs (Phase 8; client/src/constants/training.js) ----------

// How a trainee is doing overall (supervisionService). Worked out, never stored.
const LEARNER_STATUS = Object.freeze({ FALLING_BEHIND: 'falling-behind', LEARNING: 'learning', NOT_STARTED: 'not-started', COMPLETED: 'completed', NO_COURSES: 'no-courses' });
const LEARNER_STATUS_LABELS = Object.freeze({
  'falling-behind': 'Falling behind',
  learning: 'Actively learning',
  'not-started': 'Not started',
  completed: 'All completed',
  'no-courses': 'No courses',
});
// The workspace overview lists open courses due within this many days (workspaceService.js).
const OVERVIEW_DEADLINE_DAYS = 14;
// What a notification is about. Each email about training also makes a notification (D7: no bell in the UI yet).
const NOTIFICATION_TYPES = Object.freeze({
  COURSE_ASSIGNED: 'course-assigned',
  TRAINER_ASSIGNED: 'trainer-assigned',
  TRAINEE_ASSIGNED: 'trainee-assigned',
  SUBMISSION_REVIEWED: 'submission-reviewed',
  DUE_SOON: 'due-soon',
  OVERDUE: 'overdue',
});
// The email of a notification: sent, failed (the error is saved), or skipped (no email for this person).
const NOTIFICATION_EMAIL_STATUS = Object.freeze({ SENT: 'sent', FAILED: 'failed', SKIPPED: 'skipped' });
// Notifications are deleted by MongoDB this many days after they are made (a TTL index).
const NOTIFICATION_TTL_DAYS = 180;
// The daily jobs. Reminders go out at this hour (0-23) in APP_TIMEZONE, or at the first run after it.
const REMINDER_HOUR = 9;
// An upload that was started but never completed is deleted after this many hours (plan Section 6.2).
const ABANDONED_UPLOAD_HOURS = 24;
// Revoked invitations, and pending invitations past their end date, are deleted this many days later.
const OLD_INVITE_DAYS = 30;

// Limits shared by the models and (from Phase 4) the validators.
const LIMITS = Object.freeze({
  MAX_COURSE_TAGS: 10,
  MAX_TAG_LENGTH: 30,
  MAX_MATERIALS: 20,
  MAX_QUESTIONS: 30,
  MAX_OPTIONS: 6,
});

module.exports = {
  LEARNER_STATUS,
  LEARNER_STATUS_LABELS,
  OVERVIEW_DEADLINE_DAYS,
  NOTIFICATION_TYPES,
  NOTIFICATION_EMAIL_STATUS,
  NOTIFICATION_TTL_DAYS,
  REMINDER_HOUR,
  ABANDONED_UPLOAD_HOURS,
  OLD_INVITE_DAYS,
  ACTIVITY_TYPE_LABELS,
  ACTIVITY_XP,
  PERFECT_QUIZ_BONUS_XP,
  REVIEWED_TYPES,
  ACTIVITY_STATUS,
  MIN_READING_SECONDS,
  VIDEO_WATCH_RATIO,
  ASSIGNMENT_MIN_CHARACTERS,
  SHORT_ANSWER_MIN_CHARACTERS,
  TIMER_TOLERANCE_MS,
  VIDEO_BEAT_MAX_SECONDS,
  GAME_STAGES,
  REVIEW_STATUS,
  CERTIFICATE_STATUS,
  EXPIRING_SOON_DAYS,
  HAND_IN_LIMITS,
  ENROLLMENT_SOURCES,
  ENROLLMENT_SOURCE_LABELS,
  ENROLLMENT_STATUS,
  ASSIGNMENT_PRIORITIES,
  DUE_SOON_DAYS,
  UNLOCK_MODES,
  ROLES,
  ROLE_LABELS,
  USER_STATUS,
  INVITE_STATUS,
  GROUP_STATUS,
  EMAIL_STATUS,
  COURSE_STATUS,
  COURSE_LEVELS,
  COURSE_LEVEL_LABELS,
  COURSE_CATEGORIES,
  COURSE_CATEGORY_LABELS,
  ACTIVITY_TYPES,
  ASSESSMENT_TYPES,
  QUIZ_PASS_PERCENT,
  MATERIAL_KINDS,
  QUESTION_KINDS,
  SUBMISSION_FORMATS,
  LIMITS,
  FILE_KINDS,
  FILE_RULES,
  FILE_STATUS,
  RESOURCE_TYPES,
  LINK_RESOURCE_TYPES,
  RESOURCE_SOURCES,
  RESOURCE_STATUS,
  RESOURCE_TOPICS,
  TRAINEE_RESOURCE_KINDS,
  TRAINEE_RESOURCE_KIND_LABELS,
  TRAINEE_RESOURCE_CATEGORIES,
  TRAINEE_RESOURCE_CATEGORY_LABELS,
};
