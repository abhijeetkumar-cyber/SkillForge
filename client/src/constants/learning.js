/**
 * Values for course activities and the course learning flow.
 * The API sends these strings; the backend keeps the same values in models/enums.js.
 * Object.freeze() makes each object read-only.
 */

/** The kinds of learning activity inside a course. */
export const ACTIVITY_TYPES = Object.freeze({
  LESSON: 'lesson', // a reading: complete after the minimum reading time, scrolled to the end
  VIDEO: 'video', // a video: complete after watching at least VIDEO_WATCH_RATIO of it
  QUIZ: 'quiz', // questions: complete with a score of QUIZ_PASS_PERCENT or more
  ASSIGNMENT: 'assignment', // a written task: complete when a real answer is submitted (the trainer reviews it)
  PRACTICAL: 'practical', // a hands-on task: hand in a file, a link or a write-up (the trainer reviews it)
});

// The name of each activity kind.
export const ACTIVITY_TYPE_LABELS = Object.freeze({
  [ACTIVITY_TYPES.LESSON]: 'Lesson',
  [ACTIVITY_TYPES.VIDEO]: 'Video',
  [ACTIVITY_TYPES.QUIZ]: 'Quiz',
  [ACTIVITY_TYPES.ASSIGNMENT]: 'Assignment',
  [ACTIVITY_TYPES.PRACTICAL]: 'Practical task',
});

/** XP for each activity kind. */
export const ACTIVITY_XP = Object.freeze({
  [ACTIVITY_TYPES.LESSON]: 50,
  [ACTIVITY_TYPES.VIDEO]: 60,
  [ACTIVITY_TYPES.QUIZ]: 100,
  [ACTIVITY_TYPES.ASSIGNMENT]: 150,
  [ACTIVITY_TYPES.PRACTICAL]: 150,
});

/** The activity types that are assessments (the course builder lists them under "Assessments"). */
export const ASSESSMENT_TYPES = Object.freeze([ACTIVITY_TYPES.QUIZ, ACTIVITY_TYPES.ASSIGNMENT, ACTIVITY_TYPES.PRACTICAL]);

/** The activity types a trainer reviews by hand (a quiz too, when it has short-answer questions). */
export const REVIEWED_TYPES = Object.freeze([ACTIVITY_TYPES.ASSIGNMENT, ACTIVITY_TYPES.PRACTICAL]);

/** Extra XP for a perfect quiz score. */
export const PERFECT_QUIZ_BONUS_XP = 50;

/** Where one activity is for the learner. The service works it out. */
export const ACTIVITY_STATUS = Object.freeze({
  COMPLETED: 'completed', // done and validated
  CURRENT: 'current', // the learning objective now: the only one the learner can complete
  LOCKED: 'locked', // opens when the activity before it is done
});

// The text to show for each activity status.
export const ACTIVITY_STATUS_LABELS = Object.freeze({
  [ACTIVITY_STATUS.COMPLETED]: 'Completed',
  [ACTIVITY_STATUS.CURRENT]: 'Current objective',
  [ACTIVITY_STATUS.LOCKED]: 'Locked',
});

/**
 * Validation rules. The service checks them, never the interface: clicking a checkpoint only
 * opens the activity. The times are short so the demo is quick; Phase 2 sets real values per activity.
 */
export const MIN_READING_SECONDS = 8; // a lesson must be open at least this long
export const VIDEO_WATCH_RATIO = 0.9; // a video must be watched at least this much (90%)
export const QUIZ_PASS_PERCENT = 70; // the pass mark of a quiz
export const ASSIGNMENT_MIN_CHARACTERS = 120; // the shortest answer an assignment accepts

/** The five learner levels. A level opens when this part of the course is done. */
export const GAME_STAGES = Object.freeze([
  { id: 'beginner', name: 'Beginner', level: 1, fromPercent: 0 },
  { id: 'explorer', name: 'Explorer', level: 2, fromPercent: 20 },
  { id: 'skilled', name: 'Skilled', level: 3, fromPercent: 40 },
  { id: 'expert', name: 'Expert', level: 4, fromPercent: 60 },
  { id: 'master', name: 'Master', level: 5, fromPercent: 80 },
]);

