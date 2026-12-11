// The course levels and the topic list.
import { COURSE_LEVELS } from '@/constants/courses';
import { RESOURCE_TOPICS } from '@/constants/resources';

/** The options of the category and level selects. */
export const CATEGORY_OPTIONS = RESOURCE_TOPICS.map((topic) => ({ value: topic.id, label: topic.label }));
export const LEVEL_OPTIONS = COURSE_LEVELS.map((level) => ({ value: level.id, label: level.label }));

/** The empty form of a new course. */
export const EMPTY_COURSE_VALUES = {
  title: '',
  description: '',
  categoryId: '',
  level: 'beginner',
  durationMinutes: '',
  objectives: '',
  prerequisites: '',
  tags: '',
  certificateValidMonths: '',
};

/** The form values of a builder course: lists become one item per line (tags: comma-separated). */
export function toCourseFormValues(course) {
  return {
    title: course.title,
    description: course.description,
    categoryId: course.categoryId,
    level: course.level,
    durationMinutes: String(course.durationMinutes ?? ''),
    objectives: (course.objectives ?? []).join('\n'),
    prerequisites: course.prerequisites ?? '',
    tags: (course.tags ?? []).join(', '),
    certificateValidMonths: course.certificateValidMonths ? String(course.certificateValidMonths) : '',
  };
}

/**
 * Put a service error on the form: a field error next to its field, else a form error.
 * setError is react-hook-form's. The service fields match the form fields.
 */
export function showServiceError(setError, error) {
  const field = error?.field;
  if (field) setError(field, { type: 'server', message: error.message }, { shouldFocus: true });
  else setError('root.server', { type: 'server', message: error?.message ?? 'Something went wrong. Try again.' });
}
