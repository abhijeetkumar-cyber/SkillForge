// react-hook-form keeps the answer; zodResolver checks it with the zod schema.
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The checklist icon.
import { CircleCheck } from 'lucide-react';
// UI kit parts.
import { Alert, Button, Textarea } from '@/components/ui';
// The assignment schema (at least the minimum characters).
import { assignmentSchema } from '@/schemas/activitySchemas';

/**
 * A written assignment. The service checks that the answer is real: long enough,
 * enough words, and not one character repeated.
 *
 * activity: { prompt, checklist }. rules: { assignmentMinCharacters }.
 * onSubmit(evidence): a Promise; it throws ApiError on refusal.
 */
export default function AssignmentActivity({ activity, rules, onSubmit }) {
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(assignmentSchema), mode: 'onTouched', defaultValues: { text: '' } });
  // The answer length for the counter (after trimming spaces, like the check).
  const length = watch('text').trim().length;

  // Send the answer. The service error goes on the field, or at the top.
  async function submitAnswer(values) {
    try {
      await onSubmit({ text: values.text });
    } catch (error) {
      if (error.field === 'text') setError('text', { message: error.message });
      else setError('root.server', { message: error.message });
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit(submitAnswer)} className="flex flex-col gap-4">
      {/* The task. */}
      {/* The task card pinned to the workbench. */}
      <p className="rounded-2xl border-2 border-ink bg-sun-200 p-4 text-[0.9375rem] leading-relaxed font-medium text-ink shadow-[0_3px_0_0_var(--color-ink)]">{activity.prompt}</p>
      {/* What a good answer covers. */}
      <div className="rounded-xl border-2 border-dashed border-ink/30 bg-violet-50 p-3">
        <p className="font-display text-sm font-semibold text-ink">A good answer covers:</p>
        <ul className="mt-1.5 flex flex-col gap-1 text-sm text-slate-700">
          {activity.checklist.map((point) => (
            <li key={point} className="flex items-start gap-2">
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-violet-700" aria-hidden="true" />
              {point}
            </li>
          ))}
        </ul>
      </div>

      {errors.root?.server && <Alert variant="error">{errors.root.server.message}</Alert>}
      {/* The answer box, with a counter as its hint. */}
      <Textarea
        label="Your answer"
        rows={6}
        required
        hint={`${length} / ${rules.assignmentMinCharacters} characters minimum`}
        error={errors.text?.message}
        {...register('text')}
      />
      <Button type="submit" variant="game" isLoading={isSubmitting} loadingText="Checking...">
        Submit assignment
      </Button>
    </form>
  );
}
