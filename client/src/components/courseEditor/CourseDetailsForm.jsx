// react-hook-form keeps the values; zodResolver checks them with the same schema as the service.
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The plain kit.
import { FormError, SelectField, StaffButton, TextAreaField, TextField } from '@/components/staff';
// The options, and the service error helper.
import { CATEGORY_OPTIONS, LEVEL_OPTIONS, showServiceError } from '@/components/courseEditor/courseFormValues';
// Report unsaved changes to the editor page.
import useDirtyReport from '@/components/courseEditor/useDirtyReport';
// The schema.
import { courseDetailsSchema } from '@/schemas/courseBuilderSchemas';

/**
 * The course details form (Create Course, and "Course information" in the editor).
 * onSubmit(values) returns a Promise (it may resolve with the saved form values); a rejected Promise with an ApiError shows its message
 * next to the field (or above the buttons). After a save the form takes the saved values.
 */
// formId: the id of the <form>, so a button outside it (the editor's "Save draft") can send it.
export default function CourseDetailsForm({ defaultValues, submitLabel, onSubmit, onCancel, cancelLabel = 'Cancel', onDirtyChange, formId }) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm({ resolver: zodResolver(courseDetailsSchema), defaultValues, mode: 'onTouched' });
  useDirtyReport(isDirty, onDirtyChange);

  /** Send the values; on success keep them as the new saved state. */
  async function submit(values) {
    try {
      const saved = await onSubmit(values);
      reset(saved ?? values);
    } catch (error) {
      showServiceError(setError, error);
    }
  }

  return (
    <form id={formId} noValidate onSubmit={handleSubmit(submit)} className="space-y-5">
      <TextField label="Course title" required error={errors.title?.message} {...register('title')} />
      <TextAreaField label="Description" required rows={4} hint="What the course covers and who it is for." error={errors.description?.message} {...register('description')} />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <SelectField label="Category" required placeholder="Choose a category" options={CATEGORY_OPTIONS} error={errors.categoryId?.message} {...register('categoryId')} />
        <SelectField label="Skill level" required options={LEVEL_OPTIONS} error={errors.level?.message} {...register('level')} />
        <TextField label="Estimated duration (minutes)" required type="number" inputMode="numeric" min={5} error={errors.durationMinutes?.message} {...register('durationMinutes')} />
      </div>
      <TextAreaField label="Learning objectives" rows={4} hint="One objective per line." error={errors.objectives?.message} {...register('objectives')} />
      <TextAreaField label="Prerequisites" rows={2} hint="What trainees should know first. Leave empty when there are none." error={errors.prerequisites?.message} {...register('prerequisites')} />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <TextField label="Tags" hint="Search words, separated by commas. Up to 10." error={errors.tags?.message} {...register('tags')} />
        <TextField label="Certificate valid for (months)" type="number" inputMode="numeric" hint="Leave empty for a certificate that does not expire." error={errors.certificateValidMonths?.message} {...register('certificateValidMonths')} />
      </div>
      <FormError message={errors.root?.server?.message} />
      <div className="flex flex-wrap gap-2 border-t border-zinc-200 pt-4">
        <StaffButton type="submit" loading={isSubmitting}>
          {submitLabel}
        </StaffButton>
        {/* With onCancel (Create Course): leave the page. Without it (the editor): undo the unsaved edits. */}
        {onCancel ? (
          <StaffButton variant="secondary" onClick={onCancel} disabled={isSubmitting}>
            {cancelLabel}
          </StaffButton>
        ) : (
          <StaffButton variant="secondary" onClick={() => reset()} disabled={!isDirty || isSubmitting}>
            Cancel
          </StaffButton>
        )}
      </div>
    </form>
  );
}
