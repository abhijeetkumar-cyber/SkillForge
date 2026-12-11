// The form state and the schema bridge.
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The plain kit.
import { FormError, StaffButton, TextAreaField, TextField } from '@/components/staff';
// Report unsaved changes, and put service errors on the form.
import useDirtyReport from '@/components/courseEditor/useDirtyReport';
import { showServiceError } from '@/components/courseEditor/courseFormValues';
// The schema the service checks too.
import { moduleSchema } from '@/schemas/courseBuilderSchemas';

/** The title and description of a module (add and edit). onSubmit(values) may throw an ApiError. */
// formId: the id of the <form>, so a button outside it (the editor's "Save draft") can send it.
export default function ModuleForm({ defaultValues = { title: '', description: '' }, submitLabel = 'Save module', onSubmit, onCancel, onDirtyChange, formId }) {
  const { register, handleSubmit, reset, setError, formState } = useForm({ resolver: zodResolver(moduleSchema), mode: 'onTouched', defaultValues });
  const { errors, isDirty, isSubmitting } = formState;
  useDirtyReport(isDirty, onDirtyChange);

  /** Save; the saved values become the clean state. */
  async function submit(values) {
    try {
      await onSubmit(values);
      reset(values);
    } catch (error) {
      showServiceError(setError, error);
    }
  }

  return (
    <form id={formId} onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
      <FormError message={errors.root?.server?.message} />
      <TextField label="Module title" required error={errors.title?.message} {...register('title')} />
      <TextAreaField label="Description" rows={3} hint="Optional. What this module covers." error={errors.description?.message} {...register('description')} />
      <div className="flex flex-wrap gap-2 border-t border-zinc-200 pt-4">
        <StaffButton type="submit" loading={isSubmitting}>{submitLabel}</StaffButton>
        {onCancel ? (
          <StaffButton variant="secondary" onClick={onCancel} disabled={isSubmitting}>Cancel</StaffButton>
        ) : (
          <StaffButton variant="secondary" onClick={() => reset()} disabled={!isDirty || isSubmitting}>Cancel</StaffButton>
        )}
      </div>
    </form>
  );
}
