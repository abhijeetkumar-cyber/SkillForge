// The activity kinds, their words and the default pass mark.
import { ACTIVITY_TYPE_LABELS, ACTIVITY_TYPES, QUIZ_PASS_PERCENT } from '@/constants/learning';
// The question kinds and the hand-in formats.
import { QUESTION_KINDS, SUBMISSION_FORMATS } from '@/constants/courses';

/** The kinds a trainer can add, with a line about each (lessons first, then assessments). */
export const ACTIVITY_TYPE_OPTIONS = [
  { value: ACTIVITY_TYPES.LESSON, label: ACTIVITY_TYPE_LABELS[ACTIVITY_TYPES.LESSON], description: 'Reading text. The trainee reads it to the end.', group: 'Lesson' },
  { value: ACTIVITY_TYPES.VIDEO, label: ACTIVITY_TYPE_LABELS[ACTIVITY_TYPES.VIDEO], description: 'An uploaded video or a video link (YouTube, Vimeo).', group: 'Lesson' },
  { value: ACTIVITY_TYPES.QUIZ, label: ACTIVITY_TYPE_LABELS[ACTIVITY_TYPES.QUIZ], description: 'Multiple choice, true/false and short-answer questions.', group: 'Assessment' },
  { value: ACTIVITY_TYPES.ASSIGNMENT, label: ACTIVITY_TYPE_LABELS[ACTIVITY_TYPES.ASSIGNMENT], description: 'A written task with marks. You review it.', group: 'Assessment' },
  { value: ACTIVITY_TYPES.PRACTICAL, label: ACTIVITY_TYPE_LABELS[ACTIVITY_TYPES.PRACTICAL], description: 'A hands-on task: a file, a link or a write-up. You review it.', group: 'Assessment' },
];

/** A new empty question of a kind. */
export function newQuestion(kind = QUESTION_KINDS.MULTIPLE_CHOICE) {
  return { id: '', kind, text: '', options: kind === QUESTION_KINDS.MULTIPLE_CHOICE ? ['', '', '', ''] : [], answerIndex: '', guidance: '' };
}

/** The empty form of a new activity of this type. */
export function newActivityValues(type) {
  const base = { type, title: '', minutes: '10', description: '', instructions: '' };
  // The attempt rules of an assessment: no limit, retakes allowed.
  const attempts = { maxAttempts: '', retakeAllowed: true };
  if (type === ACTIVITY_TYPES.LESSON) return { ...base, intro: '', videoUrl: '', content: '' };
  if (type === ACTIVITY_TYPES.VIDEO) return { ...base, intro: '', videoFileId: null, videoUrl: '', durationSeconds: '', keyPoints: '' };
  if (type === ACTIVITY_TYPES.QUIZ) return { ...base, questions: [newQuestion()], passPercent: String(QUIZ_PASS_PERCENT), ...attempts };
  return { ...base, prompt: '', checklist: '', marks: '10', passPercent: '60', dueInDays: '', formats: [SUBMISSION_FORMATS.TEXT], ...attempts };
}

/** The form values of a builder activity: lists become text, numbers become strings. */
export function toActivityFormValues(activity) {
  const base = {
    type: activity.type,
    title: activity.title,
    minutes: String(activity.minutes ?? ''),
    description: activity.description ?? '',
    instructions: activity.instructions ?? '',
  };
  // The attempt rules as form strings ('' = no limit).
  const attempts = { maxAttempts: activity.maxAttempts ? String(activity.maxAttempts) : '', retakeAllowed: activity.retakeAllowed ?? true };
  if (activity.type === ACTIVITY_TYPES.LESSON) return { ...base, intro: activity.intro ?? '', videoUrl: activity.videoUrl ?? '', content: activity.content.join('\n\n') };
  if (activity.type === ACTIVITY_TYPES.VIDEO) {
    return {
      ...base,
      intro: activity.intro ?? '',
      videoFileId: activity.videoFile?.id ?? null,
      videoUrl: activity.videoUrl ?? '',
      durationSeconds: activity.durationSeconds ? String(activity.durationSeconds) : '',
      keyPoints: activity.keyPoints.join('\n'),
    };
  }
  if (activity.type === ACTIVITY_TYPES.QUIZ) {
    return {
      ...base,
      ...attempts,
      passPercent: String(activity.passPercent ?? QUIZ_PASS_PERCENT),
      questions: activity.questions.map((question) => ({
        id: question.id,
        kind: question.kind,
        text: question.text,
        options: question.kind === QUESTION_KINDS.MULTIPLE_CHOICE ? [...question.options] : [],
        answerIndex: question.answerIndex === null || question.answerIndex === undefined ? '' : String(question.answerIndex),
        guidance: question.guidance ?? '',
      })),
    };
  }
  return {
    ...base,
    prompt: activity.prompt,
    checklist: activity.checklist.join('\n'),
    marks: String(activity.marks ?? 10),
    passPercent: String(activity.passPercent ?? 60),
    dueInDays: activity.dueInDays ? String(activity.dueInDays) : '',
    formats: activity.formats ?? [SUBMISSION_FORMATS.TEXT],
    ...attempts,
  };
}
