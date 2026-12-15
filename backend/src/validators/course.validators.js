/**
 * Request schemas of the course builder (Phase 4): the rules and messages of
 * client/src/schemas/courseBuilderSchemas.js, written again for the backend
 * (ADR-011 §5).
 *
 * Two differences from the earlier phases, both on purpose:
 * - Numbers may arrive as text ("10"): the builder forms keep numbers as text,
 *   and the frontend schemas turn them into numbers the same way.
 * - Unknown fields are DROPPED, not refused (z.object, not z.strictObject), as the
 *   mock's parseBody() does: the forms send their own helper fields. Only the
 *   fields named here ever reach the database, so nothing extra can be saved.
 */

const { z, objectId } = require('./common');
const { COURSE_CATEGORIES, COURSE_LEVELS, MATERIAL_KINDS, QUESTION_KINDS, SUBMISSION_FORMATS, ACTIVITY_TYPES, COURSE_STATUS, LIMITS } = require('../models/enums');

// ---------- Pieces (the frontend's helpers) ----------

const wholeNumber = (message) => z.preprocess((value) => (value === '' || value === null ? undefined : Number(value)), z.number({ error: message }).int(message));
const optionalWholeNumber = (message) =>
  z.preprocess((value) => (value === '' || value === undefined || value === null ? null : Number(value)), z.number({ error: message }).int(message).nullable());
const requiredText = (label, min, max) =>
  z.string({ error: `Enter the ${label} (${min} characters or more).` }).trim().min(min, `Enter the ${label} (${min} characters or more).`).max(max, `Use ${max} characters or fewer.`);
const optionalText = (max) => z.string().trim().max(max, `Use ${max} characters or fewer.`).default('');

/** The tags of a comma-separated text (the frontend's tagsOf()). */
function tagsOf(text) {
  const seen = new Set();
  return String(text ?? '')
    .split(',')
    .map((tag) => tag.trim().replace(/\s+/g, ' '))
    .filter((tag) => tag && !seen.has(tag.toLowerCase()) && seen.add(tag.toLowerCase()));
}

// ---------- Courses ----------

/** Create Course and Edit course details. The title's inner spaces collapse, so "Git  basics" and "Git basics" are one title. */
const courseDetailsBody = z.object({
  title: requiredText('course title', 3, 120).transform((title) => title.replace(/\s+/g, ' ')),
  description: requiredText('description', 20, 2000),
  categoryId: z.enum(COURSE_CATEGORIES, { error: 'Choose a category.' }),
  level: z.enum(COURSE_LEVELS, { error: 'Choose a level.' }),
  durationMinutes: wholeNumber('Enter the duration in whole minutes.').pipe(z.number().min(5, 'A course takes at least 5 minutes.').max(6000, 'Use 6000 minutes or fewer.')),
  objectives: optionalText(2000),
  prerequisites: optionalText(1000),
  tags: optionalText(400)
    .refine((text) => tagsOf(text).length <= LIMITS.MAX_COURSE_TAGS, `Use ${LIMITS.MAX_COURSE_TAGS} tags or fewer.`)
    .refine((text) => tagsOf(text).every((tag) => tag.length <= LIMITS.MAX_TAG_LENGTH), `Keep each tag to ${LIMITS.MAX_TAG_LENGTH} characters.`),
  certificateValidMonths: optionalWholeNumber('Enter whole months.').pipe(z.number().min(1, 'Use 1 month or more.').max(60, 'Use 60 months or fewer.').nullable()),
});

/** GET /manage/courses filters. An unknown sort falls back to "updated" (the mock does the same). */
const courseListQuery = z.object({
  search: z.string().max(100, 'Use 100 characters or fewer.').default(''),
  status: z.enum(['', ...Object.values(COURSE_STATUS)], { error: 'Choose a status.' }).default(''),
  categoryId: z.enum(['', ...COURSE_CATEGORIES], { error: 'Choose a category.' }).default(''),
  assigned: z.enum(['', 'with', 'without'], { error: 'Choose with or without.' }).default(''),
  sort: z.enum(['updated', 'title', 'assigned']).catch('updated'),
});

/** GET /manage/courses/:id?version=draft|live */
const courseVersionQuery = z.object({ version: z.enum(['draft', 'live']).catch('draft') });

/** POST /manage/courses/:id/status */
const courseStatusBody = z.object({ status: z.enum(Object.values(COURSE_STATUS), { error: 'Choose draft, published or archived.' }) });

// ---------- Modules, moves ----------

const moduleBody = z.object({ title: requiredText('module title', 3, 120), description: optionalText(500) });
const moveBody = z.object({ direction: z.enum(['up', 'down'], { error: 'Choose up or down.' }) });
const moveToModuleBody = z.object({ moduleId: z.string({ error: 'Choose a module.' }).min(1, 'Choose a module.') });

// ---------- Activities ----------

/** One quiz question: multiple choice has 2 to 6 options; true/false has fixed options; short answer is marked by the trainer. */
const questionSchema = z
  .object({
    id: z.string().default(''),
    kind: z.enum(Object.values(QUESTION_KINDS), { error: 'Choose a question type.' }),
    text: requiredText('question', 5, 500),
    options: z.array(z.string().trim().max(200, 'Use 200 characters or fewer.')).default([]),
    answerIndex: optionalWholeNumber('Choose the right answer.'),
    guidance: optionalText(500),
  })
  .superRefine((question, context) => {
    if (question.kind === QUESTION_KINDS.MULTIPLE_CHOICE) {
      const options = question.options.filter(Boolean);
      if (options.length < 2) context.addIssue({ code: 'custom', message: 'Add at least 2 answer options.', path: ['options'] });
      if (options.length > 6) context.addIssue({ code: 'custom', message: 'Use 6 answer options or fewer.', path: ['options'] });
      if (question.answerIndex === null || question.answerIndex < 0 || question.answerIndex >= options.length) {
        context.addIssue({ code: 'custom', message: 'Choose the right answer.', path: ['answerIndex'] });
      }
    }
    if (question.kind === QUESTION_KINDS.TRUE_FALSE && question.answerIndex !== 0 && question.answerIndex !== 1) {
      context.addIssue({ code: 'custom', message: 'Choose True or False as the right answer.', path: ['answerIndex'] });
    }
  });

const activityBase = {
  title: requiredText('title', 3, 120),
  description: optionalText(500),
  minutes: wholeNumber('Enter the time in whole minutes.').pipe(z.number().min(1, 'Use 1 minute or more.').max(600, 'Use 600 minutes or fewer.')),
};
const videoUrl = z
  .string()
  .trim()
  .max(500, 'Use 500 characters or fewer.')
  .default('')
  .refine((url) => !url || /^https?:\/\/\S+\.\S+/.test(url), 'Enter a full link that starts with https://.');
const intro = optionalText(1000);
const attemptFields = {
  maxAttempts: optionalWholeNumber('Enter whole attempts.').pipe(z.number().min(1, 'Use 1 attempt or more.').max(20, 'Use 20 attempts or fewer.').nullable()),
  retakeAllowed: z.boolean().default(true),
};
const passPercent = wholeNumber('Enter the pass mark as a whole percent.').pipe(z.number().min(1, 'Use 1% or more.').max(100, 'Use 100% or less.'));
const reviewedFields = {
  ...activityBase,
  prompt: requiredText('task', 20, 2000),
  instructions: optionalText(2000),
  checklist: optionalText(1000),
  marks: wholeNumber('Enter the marks as a whole number.').pipe(z.number().min(1, 'Use 1 mark or more.').max(1000, 'Use 1000 marks or fewer.')),
  passPercent,
  dueInDays: optionalWholeNumber('Enter whole days.').pipe(z.number().min(1, 'Use 1 day or more.').max(365, 'Use 365 days or fewer.').nullable()),
  formats: z.array(z.enum(Object.values(SUBMISSION_FORMATS)), { error: 'Choose at least one way to hand in the work.' }).min(1, 'Choose at least one way to hand in the work.'),
  ...attemptFields,
};

/** A lesson or an assessment: "type" picks the fields. */
const activityBody = z.discriminatedUnion(
  'type',
  [
    z.object({ type: z.literal(ACTIVITY_TYPES.LESSON), ...activityBase, instructions: optionalText(2000), intro, videoUrl, content: requiredText('lesson text', 40, 20000) }),
    z.object({
      type: z.literal(ACTIVITY_TYPES.VIDEO),
      ...activityBase,
      instructions: optionalText(2000),
      intro,
      videoFileId: z.preprocess((value) => (value === '' || value === undefined ? null : value), objectId('Upload the video again.').nullable()),
      videoUrl,
      durationSeconds: optionalWholeNumber('Enter the video length in seconds.').pipe(
        z.number().min(1, 'The video must play for at least 1 second.').max(36000, 'Use 10 hours or less.').nullable(),
      ),
      keyPoints: optionalText(2000),
    }),
    z.object({
      type: z.literal(ACTIVITY_TYPES.QUIZ),
      ...activityBase,
      instructions: optionalText(2000),
      questions: z.array(questionSchema, { error: 'Add at least one question.' }).min(1, 'Add at least one question.').max(30, 'Use 30 questions or fewer.'),
      passPercent,
      ...attemptFields,
    }),
    z.object({ type: z.literal(ACTIVITY_TYPES.ASSIGNMENT), ...reviewedFields }),
    z.object({ type: z.literal(ACTIVITY_TYPES.PRACTICAL), ...reviewedFields }),
  ],
  { error: 'Choose a lesson or assessment type.' },
);

// ---------- Materials ----------

const materialFields = {
  title: requiredText('material name', 2, 120),
  description: optionalText(300),
  url: z.string().trim().max(2000, 'Use 2000 characters or fewer.').default(''),
  text: optionalText(5000),
  downloadable: z.boolean().default(true),
  // File kinds: the id of an uploaded file (POST /api/files/uploads, then complete).
  fileId: z.preprocess((value) => (value === '' || value === undefined ? null : value), objectId('Upload the file first.').nullable()),
};
/** Add a material. The service checks the content of each kind (a file, a full link, a note). */
const addMaterialBody = z.object({ kind: z.enum(Object.values(MATERIAL_KINDS), { error: 'Choose a material type.' }), ...materialFields });
/** Edit a material: the kind stays. */
const updateMaterialBody = z.object(materialFields);

/** PUT /manage/courses/:id/thumbnail: an uploaded picture, or null to remove it. */
const thumbnailBody = z.object({
  fileId: z.preprocess((value) => (value === '' || value === undefined ? null : value), objectId('Upload the picture again.').nullable()),
});

module.exports = {
  thumbnailBody,
  courseDetailsBody,
  courseListQuery,
  courseVersionQuery,
  courseStatusBody,
  moduleBody,
  moveBody,
  moveToModuleBody,
  activityBody,
  addMaterialBody,
  updateMaterialBody,
};
