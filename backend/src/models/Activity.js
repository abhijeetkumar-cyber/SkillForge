/**
 * Activity: one thing a trainee does in a live course: a lesson, a video, a
 * quiz, an assignment or a practical task.
 *
 * All five types are in ONE collection ("activities") because they share most
 * fields and the course page lists them together in order. Each type adds its
 * own fields with a Mongoose DISCRIMINATOR: a sub-model that saves into the
 * same collection and is told apart by the `type` field. For example:
 *   Activity.find({ courseId })            → every type
 *   Activity.Quiz.create({ ..., questions }) → saved with type: 'quiz'
 *
 * SECURITY: the correct answer of a quiz question (answerIndex) has
 * select: false. Normal queries leave it out, so a trainee can never read the
 * answers. Only the quiz-marking code asks for it with
 * .select('+questions.answerIndex').
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');
const { ACTIVITY_TYPES, MATERIAL_KINDS, QUESTION_KINDS, SUBMISSION_FORMATS, LIMITS } = require('./enums');

// ---------- Materials: files, links and notes under an activity ----------

const LINK_KINDS = [MATERIAL_KINDS.LINK, MATERIAL_KINDS.VIDEO_LINK];
const FILE_KINDS = [MATERIAL_KINDS.PDF, MATERIAL_KINDS.VIDEO, MATERIAL_KINDS.SLIDES, MATERIAL_KINDS.FILE];

const materialSchema = new Schema(
  {
    kind: { type: String, required: true, enum: Object.values(MATERIAL_KINDS) },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 300, default: '' },
    fileId: { type: Schema.Types.ObjectId, ref: 'File', default: null }, // pdf, video, slides, file
    url: { type: String, trim: true, maxlength: 2000, default: null }, // link, video-link
    text: { type: String, trim: true, maxlength: 5000, default: null }, // note
    downloadable: { type: Boolean, default: true },
    addedAt: { type: Date, default: Date.now },
    replacedAt: { type: Date, default: null }, // when a new file replaced the old one (Phase 4)
  },
  { timestamps: { createdAt: false, updatedAt: true } },
);

// Each kind needs its own content: a file, a web address (http or https) or a note text.
materialSchema.pre('validate', function checkMaterialContent() {
  if (FILE_KINDS.includes(this.kind) && !this.fileId) {
    this.invalidate('fileId', 'A file material needs an uploaded file.');
  }
  if (LINK_KINDS.includes(this.kind) && !/^https?:\/\/\S+$/i.test(this.url ?? '')) {
    this.invalidate('url', 'A link needs a web address that starts with http:// or https://.');
  }
  if (this.kind === MATERIAL_KINDS.NOTE && (this.text ?? '').length < 5) {
    this.invalidate('text', 'A note needs 5 or more characters.');
  }
});
materialSchema.plugin(toJSON);

// ---------- The fields every activity has ----------

const activitySchema = new Schema(
  {
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    moduleId: { type: Schema.Types.ObjectId, ref: 'Module', required: true },
    // The position in the whole course, from 1, with no gaps: the order trainees follow.
    order: { type: Number, required: true, min: 1 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    minutes: { type: Number, min: 1, max: 600, default: 5 },
    instructions: { type: String, trim: true, maxlength: 2000, default: '' },
    materials: {
      type: [materialSchema],
      default: [],
      validate: { validator: (list) => list.length <= LIMITS.MAX_MATERIALS, message: 'An activity has 20 materials or fewer.' },
    },
  },
  // discriminatorKey: the field that names the sub-model ('lesson', 'quiz' ...).
  { timestamps: true, discriminatorKey: 'type' },
);

/*
 * SECURITY: hide the quiz answers in EVERY find query.
 * select: false on questions.answerIndex (below) works only for queries made
 * through the quiz sub-model. A query through the base model, such as
 * Activity.find({ courseId }) for the course page, does not know about the
 * quiz fields and would return the answers (a test showed this). So this hook
 * runs before every find on any activity model and removes the answers,
 * unless the query asked for them by name: .select('+questions.answerIndex').
 * Aggregation pipelines skip this hook: never use aggregate() on activities
 * without a $project that drops questions.answerIndex.
 */
const ANSWER_PATH = 'questions.answerIndex';
// Every question field except the answer. Add a new question field here too.
const SAFE_QUESTION_FIELDS = ['id', 'kind', 'text', 'options', 'guidance'];
activitySchema.pre(/^find/, function hideQuizAnswers() {
  const projection = this.projection() ?? {};
  const keys = Object.keys(projection);
  // The query named the answers: the marking code wants them.
  if (keys.some((key) => key.replace(/^\+/, '') === ANSWER_PATH)) return;
  const inclusive = keys.some((key) => key !== '_id' && (projection[key] === 1 || projection[key] === true));
  if (!inclusive) {
    this.select(`-${ANSWER_PATH}`);
    return;
  }
  // An inclusive projection (.select('title questions')) returns only the fields it names,
  // and MongoDB refuses to mix "only these" with "all but these". If it names the whole
  // `questions` array, name the safe parts of a question instead.
  if (projection.questions) {
    const safe = { ...projection };
    delete safe.questions;
    for (const field of SAFE_QUESTION_FIELDS) safe[`questions.${field}`] = 1;
    this.projection(safe);
  }
});

activitySchema.index({ courseId: 1, order: 1 }, { unique: true });
activitySchema.index({ moduleId: 1 });
activitySchema.plugin(toJSON);

const Activity = model('Activity', activitySchema);

// ---------- Lesson and video ----------

const lessonSchema = new Schema({
  intro: { type: String, trim: true, maxlength: 1000, default: '' }, // "What you will learn"
  videoUrl: { type: String, trim: true, maxlength: 2000, default: null },
  content: { type: [{ type: String, maxlength: 20000 }], default: [] }, // paragraphs of reading text (the form allows 20000 characters)
});

const videoSchema = new Schema({
  intro: { type: String, trim: true, maxlength: 1000, default: '' },
  videoFileId: { type: Schema.Types.ObjectId, ref: 'File', default: null },
  videoUrl: { type: String, trim: true, maxlength: 2000, default: null },
  durationSeconds: { type: Number, min: 1, max: 36000, default: null },
  keyPoints: { type: [{ type: String, trim: true, maxlength: 2000 }], default: [] }, // one per line; the form allows 2000 in all
});

// ---------- Quiz ----------

// Question ids are short names like 'q1', as in the mock, so the schema keeps
// its own `id` field: _id: false (no ObjectId) and id: false (no automatic id).
const questionSchema = new Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 20 },
    kind: { type: String, enum: Object.values(QUESTION_KINDS), default: QUESTION_KINDS.MULTIPLE_CHOICE },
    text: { type: String, required: true, trim: true, maxlength: 500 },
    options: { type: [{ type: String, trim: true, maxlength: 200 }], default: [] }, // the form allows 200 per option
    // The position of the correct option. null for short-answer questions (a trainer reviews them).
    answerIndex: { type: Number, min: 0, default: null, select: false },
    guidance: { type: String, trim: true, maxlength: 500, default: '' }, // for the trainer who reviews
  },
  { _id: false, id: false },
);

questionSchema.pre('validate', function checkQuestion() {
  const count = this.options.length;
  if (this.kind === QUESTION_KINDS.MULTIPLE_CHOICE && (count < 2 || count > LIMITS.MAX_OPTIONS)) {
    this.invalidate('options', 'A multiple-choice question has 2 to 6 options.');
  }
  if (this.kind === QUESTION_KINDS.TRUE_FALSE && (count !== 2 || this.options[0] !== 'True' || this.options[1] !== 'False')) {
    this.invalidate('options', 'A true-false question has the options True and False.');
  }
  // answerIndex is checked only when it was loaded (it is select: false).
  if (this.kind !== QUESTION_KINDS.SHORT_ANSWER && this.answerIndex != null && this.answerIndex >= count) {
    this.invalidate('answerIndex', 'The correct answer must be one of the options.');
  }
});

// Attempts: shared by quizzes, assignments and practical tasks.
const attemptFields = {
  maxAttempts: { type: Number, min: 1, max: 20, default: null }, // null = no limit
  retakeAllowed: { type: Boolean, default: true },
};

const quizSchema = new Schema({
  questions: {
    type: [questionSchema],
    validate: {
      validator: (list) => list.length >= 1 && list.length <= LIMITS.MAX_QUESTIONS,
      message: 'A quiz has 1 to 30 questions.',
    },
  },
  passPercent: { type: Number, min: 1, max: 100, default: 70 },
  ...attemptFields,
});

// ---------- Assignment and practical task (the same fields) ----------

function handInSchema() {
  return new Schema({
    prompt: { type: String, required: true, trim: true, maxlength: 2000 },
    checklist: { type: [{ type: String, trim: true, maxlength: 1000 }], default: [] }, // one per line; the form allows 1000 in all
    marks: { type: Number, min: 1, max: 1000, default: 100 },
    passPercent: { type: Number, min: 1, max: 100, default: 70 },
    dueInDays: { type: Number, min: 1, max: 365, default: null },
    formats: {
      type: [{ type: String, enum: Object.values(SUBMISSION_FORMATS) }],
      default: [SUBMISSION_FORMATS.TEXT],
      validate: { validator: (list) => list.length >= 1, message: 'Choose at least one way to hand in the work.' },
    },
    ...attemptFields,
  });
}

// The sub-models. Each one saves into "activities" with its own `type` value.
Activity.Lesson = Activity.discriminator('Lesson', lessonSchema, ACTIVITY_TYPES.LESSON);
Activity.Video = Activity.discriminator('Video', videoSchema, ACTIVITY_TYPES.VIDEO);
Activity.Quiz = Activity.discriminator('Quiz', quizSchema, ACTIVITY_TYPES.QUIZ);
Activity.Assignment = Activity.discriminator('Assignment', handInSchema(), ACTIVITY_TYPES.ASSIGNMENT);
Activity.Practical = Activity.discriminator('Practical', handInSchema(), ACTIVITY_TYPES.PRACTICAL);

// The sub-model of each type value, for code that gets the type as text.
const MODEL_BY_TYPE = {
  [ACTIVITY_TYPES.LESSON]: Activity.Lesson,
  [ACTIVITY_TYPES.VIDEO]: Activity.Video,
  [ACTIVITY_TYPES.QUIZ]: Activity.Quiz,
  [ACTIVITY_TYPES.ASSIGNMENT]: Activity.Assignment,
  [ACTIVITY_TYPES.PRACTICAL]: Activity.Practical,
};

/** The sub-model of an activity type: Activity.forType('quiz') → Activity.Quiz (undefined if unknown). */
Activity.forType = (type) => MODEL_BY_TYPE[type];

module.exports = Activity;
