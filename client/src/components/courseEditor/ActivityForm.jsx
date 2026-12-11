// The form state, the context for the question editor and the schema bridge.
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The plain kit.
import { CheckboxField, FormError, StaffButton, TextAreaField, TextField } from '@/components/staff';
// The question list of a quiz and the video upload.
import QuestionsEditor from '@/components/courseEditor/QuestionsEditor';
import VideoUploadField from '@/components/courseEditor/VideoUploadField';
// Report unsaved changes to the editor page.
import useDirtyReport from '@/components/courseEditor/useDirtyReport';
// Put service errors on the form.
import { showServiceError } from '@/components/courseEditor/courseFormValues';
// The activity kinds.
import { ACTIVITY_TYPES } from '@/constants/learning';
// The hand-in formats and their words.
import { SUBMISSION_FORMAT_LABELS, SUBMISSION_FORMATS } from '@/constants/courses';
// The schema the service checks too.
import { activitySchema } from '@/schemas/courseBuilderSchemas';

/**
 * The form of one lesson or assessment. The fields follow the type:
 *   lesson: what you will learn, an optional video link and the reading text;
 *   video: what you will learn, the file or a link, its length and key points;
 *   quiz: questions, pass mark and the attempt rules;
 *   assignment and practical task: the task, the checklist, marks, pass mark, deadline, hand-in formats and the attempt rules.
 * onSubmit(values) saves to the draft; it may throw an ApiError (field errors show next to the field).
 * initialVideoFile: the stored video of a saved video lesson (for its name and preview).
 */
// formId: the id of the <form>, so a button outside it (the editor's "Save draft") can send it.
export default function ActivityForm({ defaultValues, submitLabel = 'Save changes', onSubmit, onCancel, onDirtyChange, initialVideoFile = null, formId }) {
  const form = useForm({ resolver: zodResolver(activitySchema), mode: 'onTouched', defaultValues });
  const { register, handleSubmit, reset, setError, formState } = form;
  const { errors, isDirty, isSubmitting } = formState;
  const type = defaultValues.type;
  const isReviewed = type === ACTIVITY_TYPES.ASSIGNMENT || type === ACTIVITY_TYPES.PRACTICAL;
  useDirtyReport(isDirty, onDirtyChange);

  /** Save; after a save the saved values become the new "clean" state. */
  async function submit(values) {
    try {
      await onSubmit(values);
      reset(values);
    } catch (error) {
      showServiceError(setError, error);
    }
  }

  return (
    <FormProvider {...form}>
      <form id={formId} onSubmit={handleSubmit(submit)} noValidate className="space-y-5">
        <FormError message={errors.root?.server?.message} />
        {/* The fields every type has. */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <TextField label="Title" required error={errors.title?.message} {...register('title')} />
          <TextField label="Time (minutes)" type="number" inputMode="numeric" min={1} required error={errors.minutes?.message} {...register('minutes')} />
        </div>
        <TextAreaField label="Short description" rows={2} hint="Trainees see this in the course outline." error={errors.description?.message} {...register('description')} />

        {type === ACTIVITY_TYPES.LESSON && (
          <>
            <TextAreaField label="What you will learn" rows={2} hint="Shown at the top of the lesson." error={errors.intro?.message} {...register('intro')} />
            <TextAreaField label="Instructions" rows={2} hint="What the trainee should do or look for." error={errors.instructions?.message} {...register('instructions')} />
            <TextField label="Video link" type="url" inputMode="url" placeholder="https://www.youtube.com/watch?v=…" hint="Optional. YouTube and Vimeo links play in the lesson; other links open in a new tab." error={errors.videoUrl?.message} {...register('videoUrl')} />
            <TextAreaField label="Lesson text" required rows={12} hint="Leave a blank line between paragraphs." error={errors.content?.message} {...register('content')} />
          </>
        )}

        {type === ACTIVITY_TYPES.VIDEO && (
          <>
            <TextAreaField label="What you will learn" rows={2} hint="Shown at the top of the lesson." error={errors.intro?.message} {...register('intro')} />
            <TextAreaField label="Instructions" rows={2} hint="What the trainee should look for in the video." error={errors.instructions?.message} {...register('instructions')} />
            <VideoUploadField initialFile={initialVideoFile} />
            <TextField label="Video link" type="url" inputMode="url" placeholder="https://vimeo.com/…" hint="Or a link in place of a file. YouTube and Vimeo play in the lesson; other links open in a new tab. A link replaces the uploaded file." error={errors.videoUrl?.message} {...register('videoUrl')} />
            <TextField label="Video length (seconds)" type="number" inputMode="numeric" min={1} hint="Filled from the file. Trainees must watch 90% of an uploaded video. Empty for a link." error={errors.durationSeconds?.message} className="max-w-xs" {...register('durationSeconds')} />
            <TextAreaField label="Key points" rows={4} hint="One point per line. Trainees see them under the video." error={errors.keyPoints?.message} {...register('keyPoints')} />
          </>
        )}

        {type === ACTIVITY_TYPES.QUIZ && (
          <>
            <TextAreaField label="Instructions" rows={2} hint="Shown before the first question." error={errors.instructions?.message} {...register('instructions')} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField label="Pass mark (%)" type="number" inputMode="numeric" min={1} max={100} required error={errors.passPercent?.message} {...register('passPercent')} />
              <TextField label="Attempts allowed" type="number" inputMode="numeric" min={1} max={20} hint="Empty: no limit." error={errors.maxAttempts?.message} {...register('maxAttempts')} />
            </div>
            <CheckboxField label="Allow a retake after a failed attempt" {...register('retakeAllowed')} />
            <QuestionsEditor />
          </>
        )}

        {isReviewed && (
          <>
            <TextAreaField label="Task" required rows={5} hint="What the trainee must do." error={errors.prompt?.message} {...register('prompt')} />
            <TextAreaField label="Instructions" rows={3} hint="How to do it and how to hand it in." error={errors.instructions?.message} {...register('instructions')} />
            <TextAreaField label="Marking checklist" rows={4} hint="One point per line. Only you see this when you review." error={errors.checklist?.message} {...register('checklist')} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <TextField label="Marks" type="number" inputMode="numeric" min={1} required error={errors.marks?.message} {...register('marks')} />
              <TextField label="Pass mark (%)" type="number" inputMode="numeric" min={1} max={100} required error={errors.passPercent?.message} {...register('passPercent')} />
              <TextField label="Deadline (days)" type="number" inputMode="numeric" min={1} hint="Days after the course is assigned. Empty: no deadline." error={errors.dueInDays?.message} {...register('dueInDays')} />
            </div>
            <fieldset>
              <legend className="text-sm font-medium text-zinc-800">The trainee hands in</legend>
              <div className="mt-2 flex flex-wrap gap-5">
                {Object.values(SUBMISSION_FORMATS).map((format) => (
                  <CheckboxField key={format} label={SUBMISSION_FORMAT_LABELS[format]} value={format} {...register('formats')} />
                ))}
              </div>
              {errors.formats?.message && <p className="mt-1 text-xs font-medium text-red-700">{errors.formats.message}</p>}
            </fieldset>
            <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
              <TextField label="Hand-ins allowed" type="number" inputMode="numeric" min={1} max={20} hint="Empty: no limit." error={errors.maxAttempts?.message} {...register('maxAttempts')} />
              <CheckboxField label="Allow a new hand-in after you return the work" {...register('retakeAllowed')} />
            </div>
          </>
        )}

        {/* Save writes to the draft only; trainees see it after "Publish updates". */}
        <div className="flex flex-wrap items-center gap-2 border-t border-zinc-200 pt-4">
          <StaffButton type="submit" loading={isSubmitting}>{submitLabel}</StaffButton>
          {onCancel ? (
            <StaffButton variant="secondary" onClick={onCancel} disabled={isSubmitting}>Cancel</StaffButton>
          ) : (
            <StaffButton variant="secondary" onClick={() => reset()} disabled={!isDirty || isSubmitting}>Cancel</StaffButton>
          )}
          <p className="text-xs text-zinc-500">Saved as a draft. Trainees see it after you publish.</p>
        </div>
      </form>
    </FormProvider>
  );
}
