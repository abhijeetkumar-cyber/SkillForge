// useFieldArray adds, removes and moves the questions; useFormContext reads the parent form.
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
// The icons.
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
// The plain kit.
import { SelectField, StaffButton, TextAreaField, TextField } from '@/components/staff';
// The question kinds and their words.
import { QUESTION_KIND_LABELS, QUESTION_KINDS } from '@/constants/courses';
// A new empty question.
import { newQuestion } from '@/components/courseEditor/activityFormValues';

// The options of the kind select.
const KIND_OPTIONS = Object.values(QUESTION_KINDS).map((kind) => ({ value: kind, label: QUESTION_KIND_LABELS[kind] }));

/** The answer options of one multiple-choice question, with the right answer as a radio button. */
function ChoiceOptions({ index }) {
  const { register, setValue, getValues, formState } = useFormContext();
  const options = useWatch({ name: `questions.${index}.options` }) ?? [];
  const answer = useWatch({ name: `questions.${index}.answerIndex` });
  const errors = formState.errors.questions?.[index];

  /** Remove one option; the right answer moves with the options after it. */
  function removeOption(position) {
    const next = getValues(`questions.${index}.options`).filter((_, at) => at !== position);
    setValue(`questions.${index}.options`, next, { shouldDirty: true });
    const current = Number(getValues(`questions.${index}.answerIndex`));
    if (current === position) setValue(`questions.${index}.answerIndex`, '', { shouldDirty: true });
    else if (current > position) setValue(`questions.${index}.answerIndex`, String(current - 1), { shouldDirty: true });
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-zinc-800">Answer options (choose the right one)</legend>
      {options.map((_, position) => (
        <div key={position} className="flex items-center gap-2">
          <input
            type="radio"
            value={String(position)}
            aria-label={`Option ${position + 1} is the right answer`}
            checked={answer === String(position)}
            onChange={() => setValue(`questions.${index}.answerIndex`, String(position), { shouldDirty: true, shouldValidate: formState.isSubmitted })}
            className="size-4 shrink-0 accent-emerald-700"
          />
          <TextField aria-label={`Option ${position + 1}`} placeholder={`Option ${position + 1}`} className="flex-1" {...register(`questions.${index}.options.${position}`)} />
          <StaffButton variant="ghost" size="icon" aria-label={`Remove option ${position + 1}`} onClick={() => removeOption(position)} disabled={options.length <= 2}>
            <X className="size-4" aria-hidden="true" />
          </StaffButton>
        </div>
      ))}
      {options.length < 6 && (
        <StaffButton variant="ghost" size="sm" leftIcon={Plus} onClick={() => setValue(`questions.${index}.options`, [...options, ''], { shouldDirty: true })}>
          Add option
        </StaffButton>
      )}
      {(errors?.options?.message || errors?.answerIndex?.message) && <p className="text-xs font-medium text-red-700">{errors.options?.message ?? errors.answerIndex?.message}</p>}
    </fieldset>
  );
}

/** One question: its kind, text, the answer (by kind) and the marking guidance for short answers. */
function QuestionCard({ index, count, onMove, onRemove }) {
  const { register, setValue, getValues, formState } = useFormContext();
  const kind = useWatch({ name: `questions.${index}.kind` });
  const answer = useWatch({ name: `questions.${index}.answerIndex` });
  const errors = formState.errors.questions?.[index];

  /** A new kind: reset the answer, and give multiple choice its option fields. */
  function changeKind(event) {
    const next = event.target.value;
    setValue(`questions.${index}.kind`, next, { shouldDirty: true });
    setValue(`questions.${index}.answerIndex`, '', { shouldDirty: true });
    if (next === QUESTION_KINDS.MULTIPLE_CHOICE && getValues(`questions.${index}.options`).length < 2) setValue(`questions.${index}.options`, ['', '', '', ''], { shouldDirty: true });
  }

  return (
    <li className="space-y-4 rounded-md border border-zinc-200 bg-zinc-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-zinc-900">Question {index + 1}</p>
        <div className="flex gap-1">
          <StaffButton variant="ghost" size="icon" aria-label={`Move question ${index + 1} up`} disabled={index === 0} onClick={() => onMove(index, index - 1)}>
            <ArrowUp className="size-4" aria-hidden="true" />
          </StaffButton>
          <StaffButton variant="ghost" size="icon" aria-label={`Move question ${index + 1} down`} disabled={index === count - 1} onClick={() => onMove(index, index + 1)}>
            <ArrowDown className="size-4" aria-hidden="true" />
          </StaffButton>
          <StaffButton variant="ghost" size="icon" aria-label={`Remove question ${index + 1}`} disabled={count === 1} onClick={() => onRemove(index)}>
            <Trash2 className="size-4" aria-hidden="true" />
          </StaffButton>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
        <SelectField label="Question type" options={KIND_OPTIONS} value={kind} onChange={changeKind} />
        <TextAreaField label="Question" required rows={2} error={errors?.text?.message} {...register(`questions.${index}.text`)} />
      </div>
      {kind === QUESTION_KINDS.MULTIPLE_CHOICE && <ChoiceOptions index={index} />}
      {kind === QUESTION_KINDS.TRUE_FALSE && (
        <fieldset>
          <legend className="text-sm font-medium text-zinc-800">Right answer</legend>
          <div className="mt-2 flex gap-5">
            {['True', 'False'].map((label, position) => (
              <label key={label} className="flex items-center gap-2 text-sm">
                <input type="radio" value={String(position)} checked={answer === String(position)} onChange={() => setValue(`questions.${index}.answerIndex`, String(position), { shouldDirty: true })} className="size-4 accent-emerald-700" />
                {label}
              </label>
            ))}
          </div>
          {errors?.answerIndex?.message && <p className="mt-1 text-xs font-medium text-red-700">{errors.answerIndex.message}</p>}
        </fieldset>
      )}
      {kind === QUESTION_KINDS.SHORT_ANSWER && (
        <TextAreaField label="Marking guidance" rows={2} hint="What a good answer says. Only you see this when you review the answer (1 mark)." error={errors?.guidance?.message} {...register(`questions.${index}.guidance`)} />
      )}
    </li>
  );
}

/** The question list of a quiz: add, edit, reorder and remove questions. */
export default function QuestionsEditor() {
  const { formState } = useFormContext();
  const { fields, append, remove, move } = useFieldArray({ name: 'questions', keyName: 'fieldKey' });
  return (
    <section aria-labelledby="questions-title" className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 id="questions-title" className="text-sm font-semibold">Questions ({fields.length})</h3>
      </div>
      <ol className="space-y-3">
        {fields.map((field, index) => (
          <QuestionCard key={field.fieldKey} index={index} count={fields.length} onMove={move} onRemove={remove} />
        ))}
      </ol>
      {formState.errors.questions?.message && <p className="text-xs font-medium text-red-700">{formState.errors.questions.message}</p>}
      <div className="flex flex-wrap gap-2">
        {Object.values(QUESTION_KINDS).map((kind) => (
          <StaffButton key={kind} variant="secondary" size="sm" leftIcon={Plus} onClick={() => append(newQuestion(kind))} disabled={fields.length >= 30}>
            {QUESTION_KIND_LABELS[kind]}
          </StaffButton>
        ))}
      </div>
    </section>
  );
}
