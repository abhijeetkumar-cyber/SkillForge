/**
 * Values for the course builder, assignments, files, trainee resources and submissions.
 * The API sends these strings; the backend keeps the same values in models/enums.js.
 * Each group has the values (for code to compare) and, where the interface shows them, the labels.
 */

/** The life of a course: a draft only its trainer and admins see; published courses can be assigned; archived courses are kept for history. */
export const COURSE_STATUS = Object.freeze({
  DRAFT: 'draft',
  PUBLISHED: 'published',
  ARCHIVED: 'archived',
});

// The words the interface shows for each course status.
export const COURSE_STATUS_LABELS = Object.freeze({
  [COURSE_STATUS.DRAFT]: 'Draft',
  [COURSE_STATUS.PUBLISHED]: 'Published',
  [COURSE_STATUS.ARCHIVED]: 'Archived',
});

/** The skill level of a course. */
export const COURSE_LEVELS = Object.freeze([
  { id: 'beginner', label: 'Beginner' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
]);

// A lookup from level id to label, like { beginner: 'Beginner' }.
export const COURSE_LEVEL_LABELS = Object.freeze(Object.fromEntries(COURSE_LEVELS.map((level) => [level.id, level.label])));

/** The kinds of learning material a trainer attaches to a lesson (and a manager to a trainee). */
export const MATERIAL_KINDS = Object.freeze({
  PDF: 'pdf', // a PDF document, opened in the built-in viewer
  VIDEO: 'video', // a video file, played in the built-in player
  SLIDES: 'slides', // a presentation file (PDF slides open in the viewer; PPTX downloads)
  FILE: 'file', // any other downloadable file (a spreadsheet, a ZIP of starter code)
  LINK: 'link', // an external learning link
  VIDEO_LINK: 'video-link', // a link to a video on another site (YouTube, Vimeo, the company video portal)
  NOTE: 'note', // a short text note written in the builder
});

// The words the interface shows for each material kind.
export const MATERIAL_KIND_LABELS = Object.freeze({
  [MATERIAL_KINDS.PDF]: 'PDF',
  [MATERIAL_KINDS.VIDEO]: 'Video',
  [MATERIAL_KINDS.SLIDES]: 'Presentation',
  [MATERIAL_KINDS.FILE]: 'Download',
  [MATERIAL_KINDS.LINK]: 'Link',
  [MATERIAL_KINDS.VIDEO_LINK]: 'Video link',
  [MATERIAL_KINDS.NOTE]: 'Note',
});

/**
 * The files each upload kind accepts: the file name endings, the MIME types the browser reports,
 * and the largest size. The checks run in fileStorageService (the browser "accept" list is only a hint).
 */
export const FILE_RULES = Object.freeze({
  [MATERIAL_KINDS.PDF]: { extensions: ['.pdf'], mimeTypes: ['application/pdf'], maxBytes: 25 * 1024 * 1024 },
  [MATERIAL_KINDS.VIDEO]: { extensions: ['.mp4', '.webm', '.mov'], mimeTypes: ['video/mp4', 'video/webm', 'video/quicktime'], maxBytes: 200 * 1024 * 1024 },
  [MATERIAL_KINDS.SLIDES]: {
    extensions: ['.pdf', '.pptx', '.ppt', '.key', '.odp'],
    mimeTypes: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.ms-powerpoint',
      'application/vnd.apple.keynote',
      'application/vnd.oasis.opendocument.presentation',
    ],
    maxBytes: 50 * 1024 * 1024,
  },
  [MATERIAL_KINDS.FILE]: { extensions: null, mimeTypes: null, maxBytes: 50 * 1024 * 1024 },
  // A course thumbnail: a small image.
  thumbnail: { extensions: ['.png', '.jpg', '.jpeg', '.webp'], mimeTypes: ['image/png', 'image/jpeg', 'image/webp'], maxBytes: 2 * 1024 * 1024 },
});

/** The material kinds that are uploaded files (the others are links and notes). */
export const FILE_MATERIAL_KINDS = Object.freeze([MATERIAL_KINDS.PDF, MATERIAL_KINDS.VIDEO, MATERIAL_KINDS.SLIDES, MATERIAL_KINDS.FILE]);

/** The most tags a course can have, and the longest tag. */
export const MAX_COURSE_TAGS = 10;
export const MAX_TAG_LENGTH = 30;

/** The kinds of question a quiz can have. Multiple choice and true/false are marked at once; short answers go to the trainer. */
export const QUESTION_KINDS = Object.freeze({
  MULTIPLE_CHOICE: 'multiple-choice',
  TRUE_FALSE: 'true-false',
  SHORT_ANSWER: 'short-answer',
});

// The words the interface shows for each question kind.
export const QUESTION_KIND_LABELS = Object.freeze({
  [QUESTION_KINDS.MULTIPLE_CHOICE]: 'Multiple choice',
  [QUESTION_KINDS.TRUE_FALSE]: 'True or false',
  [QUESTION_KINDS.SHORT_ANSWER]: 'Short answer',
});

/** What an assignment or a practical task asks the trainee to hand in. */
export const SUBMISSION_FORMATS = Object.freeze({
  TEXT: 'text', // a written answer
  FILE: 'file', // an uploaded file (a PDF, a ZIP, a document)
  LINK: 'link', // a link (a repository, a shared document)
});

// The words the interface shows for each submission format.
export const SUBMISSION_FORMAT_LABELS = Object.freeze({
  [SUBMISSION_FORMATS.TEXT]: 'Written answer',
  [SUBMISSION_FORMATS.FILE]: 'File upload',
  [SUBMISSION_FORMATS.LINK]: 'Link',
});

/** The review state of a submission (an assignment, a practical task, or a quiz with short answers). */
export const REVIEW_STATUS = Object.freeze({
  PENDING: 'pending', // handed in, the trainer has not reviewed it yet
  PASSED: 'passed', // the trainer accepted it
  RETURNED: 'returned', // the trainer sent it back; the trainee hands it in again
});

// The words the interface shows for each review state.
export const REVIEW_STATUS_LABELS = Object.freeze({
  [REVIEW_STATUS.PENDING]: 'Waiting for review',
  [REVIEW_STATUS.PASSED]: 'Passed',
  [REVIEW_STATUS.RETURNED]: 'Returned for changes',
});

/** The priority of an assigned course. */
export const ASSIGNMENT_PRIORITIES = Object.freeze([
  { id: 'low', label: 'Low' },
  { id: 'normal', label: 'Normal' },
  { id: 'high', label: 'High' },
]);

// A lookup from priority id to label.
export const ASSIGNMENT_PRIORITY_LABELS = Object.freeze(Object.fromEntries(ASSIGNMENT_PRIORITIES.map((item) => [item.id, item.label])));

/** The categories of a resource a manager adds to one trainee. */
export const TRAINEE_RESOURCE_CATEGORIES = Object.freeze([
  { id: 'reference', label: 'Reference document' },
  { id: 'policy', label: 'Policy' },
  { id: 'guide', label: 'How-to guide' },
  { id: 'reading', label: 'Extra reading' },
  { id: 'template', label: 'Template' },
]);

// A lookup from category id to label.
export const TRAINEE_RESOURCE_CATEGORY_LABELS = Object.freeze(
  Object.fromEntries(TRAINEE_RESOURCE_CATEGORIES.map((item) => [item.id, item.label])),
);
