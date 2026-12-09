// useMemo builds the schema once per quiz; useState holds the last failed attempt.
import { useMemo, useState } from 'react';
// react-hook-form keeps the answers; zodResolver checks them with the zod schema.
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The result icons.
import { CircleCheck, CircleX } from 'lucide-react';
// UI kit parts.
import { Alert, Button, RadioCard } from '@/components/ui';
// The quiz schema: one answer per question.
import { quizSchema } from '@/schemas/activitySchemas';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

/**
 * A quiz. The answers go to the service, which grades them against an answer key
 * the browser never gets. Below the pass mark there is no credit: the trainee sees
 * which questions were wrong and tries again.
 *
 * activity: { questions: [{ id, text, options }] }. rules: { quizPassPercent }.
 * onSubmit(evidence): a Promise with the result; it throws ApiError on refusal.
 */
export default function QuizActivity({ activity, rules, onSubmit }) {
  // The schema for these questions.
  const schema = useMemo(() => quizSchema(activity.questions), [activity.questions]);
  // The form. Every answer starts empty (null).
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: Object.fromEntries(activity.questions.map((question) => [question.id, null])),
  });
  // The last failed attempt: { score, results }, or null.
  const [attempt, setAttempt] = useState(null);

  // Send the answers as numbers. A pass closes the quiz (the modal shows the result).
  async function submitAnswers(values) {
    const answers = Object.fromEntries(Object.entries(values).map(([id, value]) => [id, Number(value)]));
    try {
      const result = await onSubmit({ answers });
      // Failed: keep the answers on screen with the marks.
      if (!result.passed) setAttempt(result);
    } catch (error) {
      // A missing answer: show it on that question. Anything else: at the top.
      if (error.field) setError(error.field, { message: error.message });
      else setError('root.server', { message: error.message });
    }
  }

  // Start again: clear the answers and the marks.
  function retry() {
    setAttempt(null);
    reset();
  }

  // The mark of one question in the failed attempt, or undefined.
  const resultOf = (questionId) => attempt?.results.find((result) => result.questionId === questionId);

  return (
    <form noValidate onSubmit={handleSubmit(submitAnswers)} className="flex flex-col gap-5">
      {/* The score of a failed attempt. */}
      {attempt && (
        <Alert variant="warning" title={`You scored ${attempt.score}%`}>
          You need {rules.quizPassPercent}% to pass. Check the marked questions and try again.
        </Alert>
      )}
      {errors.root?.server && <Alert variant="error">{errors.root.server.message}</Alert>}

      {activity.questions.map((question, number) => {
        const mark = resultOf(question.id);
        const errorId = `${question.id}-error`;
        return (
          // One question: a fieldset with the question as its legend.
          // disabled on the fieldset locks every option while the marks of a failed attempt show.
          <fieldset
            key={question.id}
            disabled={Boolean(attempt)}
            aria-describedby={errors[question.id] ? errorId : undefined}
            className={cn(
              'rounded-2xl border-2 bg-paper p-3 shadow-[0_3px_0_0_var(--color-ink)] sm:p-4',
              mark ? (mark.correct ? 'border-grass-700 bg-grass-100' : 'border-red-600 bg-red-50') : 'border-ink',
            )}
          >
            <legend className="flex items-start gap-2 px-1 font-display text-[0.9375rem] font-semibold text-ink">
              {/* The question number on a small sun sticker. */}
              <span className="grid size-6 shrink-0 place-items-center rounded-full border-2 border-ink bg-sun-300 text-xs" aria-hidden="true">
                {number + 1}
              </span>
              <span>
                <span className="sr-only">{number + 1}. </span>
                {question.text}
              </span>
            </legend>
            {/* The mark after a failed attempt. */}
            {mark && (
              <p className={cn('mb-2 flex items-center gap-1.5 text-sm font-semibold', mark.correct ? 'text-emerald-700' : 'text-red-700')}>
                {mark.correct ? <CircleCheck className="size-4" aria-hidden="true" /> : <CircleX className="size-4" aria-hidden="true" />}
                {mark.correct ? 'Correct' : 'Not correct'}
              </p>
            )}
            {/* The options. The value is the option position as text. */}
            <div className="mt-2 grid grid-cols-1 gap-2">
              {question.options.map((option, index) => (
                <RadioCard key={option} label={option} value={String(index)} {...register(question.id)} />
              ))}
            </div>
            {/* The field error, like "Choose an answer." */}
            {errors[question.id] && (
              <p id={errorId} className="mt-2 text-sm font-medium text-red-700">
                {errors[question.id].message}
              </p>
            )}
          </fieldset>
        );
      })}

      {/* Submit, or try again after a failed attempt. */}
      {attempt ? (
        <Button variant="game" onClick={retry}>
          Try again
        </Button>
      ) : (
        <Button type="submit" variant="game" isLoading={isSubmitting} loadingText="Grading...">
          Submit answers
        </Button>
      )}
    </form>
  );
}
