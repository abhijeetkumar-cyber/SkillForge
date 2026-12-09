// zod builds validation rules that react-hook-form checks through zodResolver.
import { z } from 'zod';
// The shortest answer that an assignment accepts. The service checks the same limit.
import { ASSIGNMENT_MIN_CHARACTERS } from '@/constants/learning';

/**
 * The assignment form of a course activity: one written answer.
 * The browser check gives fast feedback; the service checks again (the real rule).
 */
export const assignmentSchema = z.object({
  // The answer text. trim() removes spaces at the start and end before the checks.
  text: z
    .string()
    .trim()
    // Too short: tell the trainee how many characters the answer needs.
    .min(ASSIGNMENT_MIN_CHARACTERS, `Write at least ${ASSIGNMENT_MIN_CHARACTERS} characters.`)
    // A very long answer is most likely pasted by mistake.
    .max(3000, 'Keep your answer under 3000 characters.'),
});

/**
 * The quiz form: one chosen option per question. The questions differ per quiz,
 * so this function builds the schema from them. Radio buttons give the option
 * position as text ("0" to "3"); the page turns it into a number before it sends it.
 *
 *   quizSchema([{ id: 'q1' }, { id: 'q2' }])  ->  z.object({ q1: ..., q2: ... })
 */
export function quizSchema(questions) {
  // One rule per question id. An unchosen radio group gives null, which is not a string.
  const shape = Object.fromEntries(
    questions.map((question) => [question.id, z.string({ error: 'Choose an answer.' }).min(1, 'Choose an answer.')]),
  );
  return z.object(shape);
}
