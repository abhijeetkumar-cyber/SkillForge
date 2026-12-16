// useMemo builds the schema once per quiz.
import { useMemo } from 'react';
// The form state and the schema bridge.
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// zod describes the answers.
import { z } from 'zod';
// Icons.
import { CircleCheck, CircleX } from 'lucide-react';
// UI kit parts.
import { Alert, RadioCard, Textarea } from '@/components/ui';
// The question kinds.
import { QUESTION_KINDS } from '@/constants/courses';
// cn joins class names.
import { cn } from '@/lib/cn';

/** The schema of one quiz: a chosen option for each choice question, 10 characters or more for a short answer. */
function quizAnswersSchema(questions) {
  return z.object(
    Object.fromEntries(
      questions.map((question) => [
        question.id,
        question.kind === QUESTION_KINDS.SHORT_ANSWER
          ? z.string({ error: 'Write your answer.' }).trim().min(10, 'Write at least 10 characters.').max(2000, 'Use 2000 characters or fewer.')
          : z.string({ error: 'Choose an answer.' }).min(1, 'Choose an answer.'),
      ]),
    ),
  );
}

/**
 * The questions of a quiz as one form (the page's action bar sends it with form={formId}).
 * The service grades the choice questions against a key the browser never gets; short answers go
 * to the trainer. result: the last failed try ({ score, results }). Since the security audit of 2026-12-15 the
 * server sends results: null after a failed try (only the score), so no question is marked; marks show only if it sends them.
 * onSubmit(evidence) returns the service result; it may throw an ApiError (shown on the form).
 */
export default function QuizForm({ formId, questions, result, disabled, onSubmit }) {
  const schema = useMemo(() => quizAnswersSchema(questions), [questions]);
  const { register, handleSubmit, setError, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: Object.fromEntries(questions.map((question) => [question.id, question.kind === QUESTION_KINDS.SHORT_ANSWER ? '' : null])),
  });

  /** Turn the form values into the evidence: option numbers, and the short answers as text. */
  async function submit(values) {
    const answers = Object.fromEntries(
      questions.map((question) => [question.id, question.kind === QUESTION_KINDS.SHORT_ANSWER ? values[question.id].trim() : Number(values[question.id])]),
    );
    try {
      await onSubmit({ answers });
    } catch (error) {
      // A field error goes next to its question, anything else at the top.
      if (error.field && questions.some((question) => question.id === error.field)) setError(error.field, { message: error.message });
      else setError('root.server', { message: error.message });
    }
  }

  // The mark of one question after a failed try (none since 2026-12-15: the server sends only the score).
  const markOf = (questionId) => result?.results?.find((row) => row.questionId === questionId);

  return (
    <form id={formId} noValidate onSubmit={handleSubmit(submit)} className="flex flex-col gap-4">
      {errors.root?.server && <Alert variant="error">{errors.root.server.message}</Alert>}
      {questions.map((question, number) => {
        const mark = markOf(question.id);
        const errorId = `${question.id}-error`;
        return (
          <fieldset
            key={question.id}
            disabled={disabled}
            aria-describedby={errors[question.id] ? errorId : undefined}
            className={cn('rounded-2xl border bg-white p-5 sm:p-6', mark ? (mark.correct ? 'border-gold-500/60 bg-gold-200/20' : 'border-red-300 bg-red-50') : 'border-line')}
          >
            <legend className="flex items-start gap-3 px-1 text-base font-medium text-slate-900">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-forest-900 font-serif text-sm text-gold-200" aria-hidden="true">{number + 1}</span>
              <span><span className="sr-only">Question {number + 1}: </span>{question.text}</span>
            </legend>
            {mark && (
              <p className={cn('mt-1 flex items-center gap-1.5 text-sm font-semibold', mark.correct ? 'text-gold-700' : 'text-red-700')}>
                {mark.correct ? <CircleCheck className="size-4" aria-hidden="true" /> : <CircleX className="size-4" aria-hidden="true" />}
                {mark.correct ? 'Correct' : 'Not correct'}
              </p>
            )}
            {question.kind === QUESTION_KINDS.SHORT_ANSWER ? (
              <Textarea className="mt-2" label="Your answer" rows={3} hint="Your trainer marks this answer." error={errors[question.id]?.message} {...register(question.id)} />
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-2.5">
                {question.options.map((option, index) => (
                  <RadioCard key={`${question.id}-${option}`} label={option} value={String(index)} {...register(question.id)} />
                ))}
              </div>
            )}
            {errors[question.id] && question.kind !== QUESTION_KINDS.SHORT_ANSWER && (
              <p id={errorId} className="mt-2 text-sm font-medium text-red-700">{errors[question.id].message}</p>
            )}
          </fieldset>
        );
      })}
    </form>
  );
}
