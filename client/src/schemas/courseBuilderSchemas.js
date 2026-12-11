// zod describes the shape of data and checks it.
import { z } from 'zod';
// The course levels, material kinds, question kinds and hand-in formats.
import { COURSE_LEVELS, MATERIAL_KINDS, MAX_COURSE_TAGS, MAX_TAG_LENGTH, QUESTION_KINDS, SUBMISSION_FORMATS } from '@/constants/courses';
// The activity kinds (lesson, video, quiz, assignment, practical task).
import { ACTIVITY_TYPES } from '@/constants/learning';
// The course topics (the same list as the learning resources).
import { RESOURCE_TOPICS } from '@/constants/resources';

/*
 * The forms of the trainer's course builder. The pages validate with these schemas (zodResolver),
 * and courseBuilderService checks them again (a server must not trust the browser).
 * Long lists (objectives, key points, checklist) are typed one per line; the service splits the lines.
 */

// A whole number from a form input: "12" and 12 both become 12. '' becomes undefined (so "required" shows).
const wholeNumber = (message) =>
  z.preprocess((value) => (value === '' || value === null ? undefined : Number(value)), z.number({ error: message }).int(message));

// An optional whole number: '' and null become null.
const optionalWholeNumber = (message) =>
  z.preprocess((value) => (value === '' || value === undefined || value === null ? null : Number(value)), z.number({ error: message }).int(message).nullable());

// A short text that must not be empty, with a length limit.
const requiredText = (label, min, max) => z.string().trim().min(min, `Enter the ${label} (${min} characters or more).`).max(max, `Use ${max} characters or fewer.`);

// A text that may be empty, with a length limit.
const optionalText = (max) => z.string().trim().max(max, `Use ${max} characters or fewer.`).default('');

/** The tags of a comma-separated text: trimmed, without empty ones and without repeats (case ignored). */
export function tagsOf(text) {
  const seen = new Set();
  return String(text ?? '')
    .split(',')
    .map((tag) => tag.trim().replace(/\s+/g, ' '))
    .filter((tag) => tag && !seen.has(tag.toLowerCase()) && seen.add(tag.toLowerCase()));
}

/** The course details form: Create Course and Edit course details. */
export const courseDetailsSchema = z.object({
  title: requiredText('course title', 3, 120),
  description: requiredText('description', 20, 2000),
  // One of the course topics.
  categoryId: z.enum(RESOURCE_TOPICS.map((topic) => topic.id), { error: 'Choose a category.' }),
  level: z.enum(COURSE_LEVELS.map((level) => level.id), { error: 'Choose a level.' }),
  // How long the whole course takes, in minutes.
  durationMinutes: wholeNumber('Enter the duration in whole minutes.').pipe(
    z.number().min(5, 'A course takes at least 5 minutes.').max(6000, 'Use 6000 minutes or fewer.'),
  ),
  // What the trainee will be able to do: one objective per line.
  objectives: optionalText(2000),
  // What the trainee should know first, or "".
  prerequisites: optionalText(1000),
  // Search words, separated by commas, like "security, owasp".
  tags: optionalText(400).refine((text) => tagsOf(text).length <= MAX_COURSE_TAGS, `Use ${MAX_COURSE_TAGS} tags or fewer.`)
    .refine((text) => tagsOf(text).every((tag) => tag.length <= MAX_TAG_LENGTH), `Keep each tag to ${MAX_TAG_LENGTH} characters.`),
  // How many months the certificate is valid, or empty for "never expires".
  certificateValidMonths: optionalWholeNumber('Enter whole months.').pipe(
    z.number().min(1, 'Use 1 month or more.').max(60, 'Use 60 months or fewer.').nullable(),
  ),
});

/** A module (a unit of the course). */
export const moduleSchema = z.object({
  title: requiredText('module title', 3, 120),
  description: optionalText(500),
});

/** One quiz question. Multiple choice has 2 to 6 options; true/false has none (the options are fixed); short answer is marked by the trainer. */
const questionSchema = z
  .object({
    // The id inside the quiz, like "q1". The service numbers the questions again in order.
    id: z.string().default(''),
    kind: z.enum(Object.values(QUESTION_KINDS), { error: 'Choose a question type.' }),
    text: requiredText('question', 5, 500),
    // The answer options (multiple choice only). Empty lines are dropped.
    options: z.array(z.string().trim().max(200, 'Use 200 characters or fewer.')).default([]),
    // The position of the right option (multiple choice: 0 to options - 1; true/false: 0 = True, 1 = False).
    answerIndex: optionalWholeNumber('Choose the right answer.'),
    // What a good short answer says, for the trainer who marks it.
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

// The fields every lesson and assessment has.
const activityBase = {
  title: requiredText('title', 3, 120),
  // A short summary the trainee sees in the course outline.
  description: optionalText(500),
  // About how long it takes the trainee.
  minutes: wholeNumber('Enter the time in whole minutes.').pipe(z.number().min(1, 'Use 1 minute or more.').max(600, 'Use 600 minutes or fewer.')),
};

// A video link (YouTube, Vimeo or another site), or '' for none.
const videoUrl = z
  .string()
  .trim()
  .max(500, 'Use 500 characters or fewer.')
  .default('')
  .refine((url) => !url || /^https?:\/\/\S+\.\S+/.test(url), 'Enter a full link that starts with https://.');

// "What you will learn": a short text shown at the top of the lesson.
const intro = optionalText(1000);

// The attempt rules of a quiz, an assignment and a practical task.
const attemptFields = {
  // How many tries the trainee has: empty = no limit.
  maxAttempts: optionalWholeNumber('Enter whole attempts.').pipe(z.number().min(1, 'Use 1 attempt or more.').max(20, 'Use 20 attempts or fewer.').nullable()),
  // May the trainee try again after a failed quiz, or hand in again after a return?
  retakeAllowed: z.boolean().default(true),
};

// The pass mark of an assessment, in percent.
const passPercent = wholeNumber('Enter the pass mark as a whole percent.').pipe(z.number().min(1, 'Use 1% or more.').max(100, 'Use 100% or less.'));

// The fields of an assignment and a practical task (the trainer reviews both).
const reviewedFields = {
  ...activityBase,
  // The task itself.
  prompt: requiredText('task', 20, 2000),
  // How to do it and how to hand it in.
  instructions: optionalText(2000),
  // What a good answer covers: one point per line. The trainer sees it when marking.
  checklist: optionalText(1000),
  marks: wholeNumber('Enter the marks as a whole number.').pipe(z.number().min(1, 'Use 1 mark or more.').max(1000, 'Use 1000 marks or fewer.')),
  passPercent,
  // The deadline, counted in days from the day the course is assigned, or empty for none.
  dueInDays: optionalWholeNumber('Enter whole days.').pipe(z.number().min(1, 'Use 1 day or more.').max(365, 'Use 365 days or fewer.').nullable()),
  // What the trainee hands in: at least one of written answer, file, link.
  formats: z.array(z.enum(Object.values(SUBMISSION_FORMATS))).min(1, 'Choose at least one way to hand in the work.'),
  ...attemptFields,
};

/** A lesson or an assessment. "type" picks the fields (a discriminated union). */
export const activitySchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal(ACTIVITY_TYPES.LESSON),
    ...activityBase,
    // What the trainee should do (shown above the lesson text).
    instructions: optionalText(2000),
    intro,
    // An optional video link shown above the reading text.
    videoUrl,
    // The reading text. A blank line starts a new paragraph.
    content: requiredText('lesson text', 40, 20000),
  }),
  z.object({
    type: z.literal(ACTIVITY_TYPES.VIDEO),
    ...activityBase,
    instructions: optionalText(2000),
    intro,
    // The uploaded video (fileStorageService), or null for a video link or the built-in slide videos of the demo courses.
    videoFileId: z.string().nullable().default(null),
    // A video link in place of a file (the service needs one of the two).
    videoUrl,
    // How long the video plays, in seconds (read from the file when it is uploaded; empty for a link).
    durationSeconds: optionalWholeNumber('Enter the video length in seconds.').pipe(z.number().min(1, 'The video must play for at least 1 second.').max(36000, 'Use 10 hours or less.').nullable()),
    // The main points: one per line.
    keyPoints: optionalText(2000),
  }),
  z.object({
    type: z.literal(ACTIVITY_TYPES.QUIZ),
    ...activityBase,
    instructions: optionalText(2000),
    questions: z.array(questionSchema).min(1, 'Add at least one question.').max(30, 'Use 30 questions or fewer.'),
    passPercent,
    ...attemptFields,
  }),
  z.object({ type: z.literal(ACTIVITY_TYPES.ASSIGNMENT), ...reviewedFields }),
  z.object({ type: z.literal(ACTIVITY_TYPES.PRACTICAL), ...reviewedFields }),
]);

/** A material under a lesson: a file (the service checks the file itself), a link or a note. */
export const materialSchema = z
  .object({
    kind: z.enum(Object.values(MATERIAL_KINDS), { error: 'Choose a material type.' }),
    title: requiredText('material name', 2, 120),
    // A short line about the material, or "".
    description: optionalText(300),
    // A link (link and video link kinds only).
    url: z.string().trim().default(''),
    // The note text (note kind only).
    text: optionalText(5000),
    // May the trainee download the file? (file kinds only)
    downloadable: z.boolean().default(true),
  })
  .superRefine((material, context) => {
    if ((material.kind === MATERIAL_KINDS.LINK || material.kind === MATERIAL_KINDS.VIDEO_LINK) && !/^https?:\/\/\S+\.\S+/.test(material.url)) {
      context.addIssue({ code: 'custom', message: 'Enter a full link that starts with https://.', path: ['url'] });
    }
    if (material.kind === MATERIAL_KINDS.NOTE && material.text.length < 5) {
      context.addIssue({ code: 'custom', message: 'Write the note (5 characters or more).', path: ['text'] });
    }
  });
