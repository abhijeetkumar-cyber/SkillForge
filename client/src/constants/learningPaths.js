/**
 * Values for learning paths (the "career quest"). The API sends these strings,
 * and the backend keeps the same values in models/enums.js.
 * Object.freeze() makes each object read-only.
 */

/**
 * The levels of every path, in order. A new joiner goes through them from top to bottom.
 * Level 1 is the same for everyone; levels 2 to 5 are different for each role.
 */
export const PATH_STAGES = Object.freeze({
  ONBOARDING: 'onboarding', // company induction and compliance, the same for every role
  FOUNDATIONS: 'foundations', // the basics of the role
  CORE: 'core', // the main tools and skills of the role
  ADVANCED: 'advanced', // the harder topics that make the person project-ready
  PROJECT: 'project', // team process and a capstone project
});

// The order of the levels. The service sorts the courses of a path with this list.
export const PATH_STAGE_ORDER = Object.freeze([
  PATH_STAGES.ONBOARDING,
  PATH_STAGES.FOUNDATIONS,
  PATH_STAGES.CORE,
  PATH_STAGES.ADVANCED,
  PATH_STAGES.PROJECT,
]);

// The name of each level, as the game shows it.
export const PATH_STAGE_LABELS = Object.freeze({
  [PATH_STAGES.ONBOARDING]: 'Onboarding',
  [PATH_STAGES.FOUNDATIONS]: 'Foundations',
  [PATH_STAGES.CORE]: 'Core skills',
  [PATH_STAGES.ADVANCED]: 'Advanced',
  [PATH_STAGES.PROJECT]: 'Project ready',
});

/** The groups of roles a fresher can join, so the path explorer can show them in tabs. */
export const TRACK_CATEGORIES = Object.freeze({
  ENGINEERING: 'engineering', // people who build software
  DATA_AI: 'data-ai', // people who work with data and AI models
  CLOUD_QUALITY: 'cloud-quality', // testing, cloud, security and IT support
  DESIGN: 'design', // product and interface design
  BUSINESS: 'business', // analysis, delivery, sales and marketing
  CORPORATE: 'corporate', // HR and finance
});

// The name of each group of roles.
export const TRACK_CATEGORY_LABELS = Object.freeze({
  [TRACK_CATEGORIES.ENGINEERING]: 'Software engineering',
  [TRACK_CATEGORIES.DATA_AI]: 'Data and AI',
  [TRACK_CATEGORIES.CLOUD_QUALITY]: 'Quality, cloud and security',
  [TRACK_CATEGORIES.DESIGN]: 'Design',
  [TRACK_CATEGORIES.BUSINESS]: 'Business and delivery',
  [TRACK_CATEGORIES.CORPORATE]: 'Corporate functions',
});

/** Where one course is for the person. The service works it out from the finished courses. */
export const PATH_COURSE_STATUS = Object.freeze({
  COMPLETED: 'completed', // eaten by the snake
  CURRENT: 'current', // the next course: the only course the person can finish now
  LOCKED: 'locked', // later in the order: opens when the course before it is done
});

// The text to show for each course status.
export const PATH_COURSE_STATUS_LABELS = Object.freeze({
  [PATH_COURSE_STATUS.COMPLETED]: 'Completed',
  [PATH_COURSE_STATUS.CURRENT]: 'Up next',
  [PATH_COURSE_STATUS.LOCKED]: 'Locked',
});

/** Points (XP) given for each hour of a course. A 6-hour course gives 60 XP. */
export const XP_PER_HOUR = 10;
