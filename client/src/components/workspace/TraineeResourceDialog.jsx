// useState keeps the chosen PDF file and its error.
import { useState } from 'react';
// useMutation saves the resource.
import { useMutation, useQueryClient } from '@tanstack/react-query';
// react-hook-form keeps the form; zodResolver checks it with the schema.
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The plain kit.
import { CheckboxField, FormError, SelectField, StaffButton, StaffDialog, StaffField, TextAreaField, TextField, staffToast } from '@/components/staff';
// The categories of a trainee resource.
import { TRAINEE_RESOURCE_CATEGORIES } from '@/constants/courses';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The size in words.
import { formatBytes } from '@/lib/formatBytes';
// The kinds and the schema.
import { TRAINEE_RESOURCE_KINDS, traineeResourceSchema } from '@/schemas/traineeResourceSchemas';
// The add and update calls.
import { addTraineeResource, updateTraineeResource } from '@/services/traineeResourceService';

// The options of the menus.
const CATEGORY_OPTIONS = TRAINEE_RESOURCE_CATEGORIES.map((item) => ({ value: item.id, label: item.label }));
const KIND_OPTIONS = TRAINEE_RESOURCE_KINDS.map((item) => ({ value: item.id, label: item.label }));

/**
 * Add or edit a resource on a trainee's profile: a PDF (stored), a video link or an external link,
 * with a title, description, category, instructions and "downloadable" (PDF only).
 * Resources are extra material for one trainee; they are not course lessons.
 *   trainees: [{ id, name }] shows a trainee menu (the Resources page); traineeId fixes the trainee (the profile).
 *   resource: the resource to edit, or null to add one.
 */
export default function TraineeResourceDialog({ open, onClose, traineeId = '', trainees = null, resource = null }) {
  const queryClient = useQueryClient();
  const isEdit = Boolean(resource);
  // The chosen PDF (not a form value: a File cannot go through zod) and its error.
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState(null);
  // The trainee of a new resource when the page shows the trainee menu.
  const [chosenTrainee, setChosenTrainee] = useState(traineeId);
  const [traineeError, setTraineeError] = useState(null);
  const { register, handleSubmit, control, setError, formState } = useForm({
    resolver: zodResolver(traineeResourceSchema),
    mode: 'onTouched',
    defaultValues: {
      kind: resource?.kind ?? 'pdf',
      title: resource?.title ?? '',
      description: resource?.description ?? '',
      categoryId: resource?.categoryId ?? TRAINEE_RESOURCE_CATEGORIES[0].id,
      url: resource?.url ?? '',
      downloadable: resource?.downloadable ?? true,
      instructions: resource?.instructions ?? '',
    },
  });
  const kind = useWatch({ control, name: 'kind' });
  const { errors } = formState;
  const save = useMutation({
    mutationFn: (values) => (isEdit ? updateTraineeResource(resource.id, { ...values, file }) : addTraineeResource(chosenTrainee, { ...values, file })),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      staffToast.success(isEdit ? `${saved.title} is saved.` : `${saved.title} is added for ${saved.trainee?.name ?? 'the trainee'}.`);
      onClose();
    },
    onError: (error) => {
      // A file problem (type, size, empty) goes under the file field.
      if (['FILE_TYPE', 'FILE_TOO_LARGE', 'FILE_EMPTY', 'STORAGE_FULL'].includes(error.code) || error.field === 'file') setFileError(error.message);
      else if (error.field) setError(error.field, { type: 'server', message: error.message });
      else setError('root.server', { type: 'server', message: error.message });
    },
  });

  /** Check the parts zod cannot (trainee, file), then save. */
  function onSubmit(values) {
    let ok = true;
    if (!isEdit && !chosenTrainee) {
      setTraineeError('Choose a trainee.');
      ok = false;
    }
    // A new PDF resource (or a link changed into a PDF) needs a file.
    if (values.kind === 'pdf' && !file && !(isEdit && resource.file)) {
      setFileError('Choose a PDF file.');
      ok = false;
    }
    if (ok) save.mutate(values);
  }

  const formId = `resource-form-${resource?.id ?? 'new'}`;
  return (
    <StaffDialog
      open={open}
      onClose={onClose}
      size="lg"
      title={isEdit ? `Edit “${resource.title}”` : 'Add a resource'}
      description="Extra material for one trainee: a PDF, a video link or a web page. It shows on the trainee's Resources page, not inside a course."
      footer={
        <>
          <StaffButton variant="secondary" onClick={onClose}>Cancel</StaffButton>
          <StaffButton type="submit" form={formId} loading={save.isPending}>
            {isEdit ? 'Save resource' : 'Add resource'}
          </StaffButton>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {trainees && !isEdit && (
          <SelectField
            label="Trainee"
            required
            placeholder="Choose a trainee"
            options={trainees.map((person) => ({ value: person.id, label: person.name }))}
            value={chosenTrainee}
            onChange={(event) => {
              setChosenTrainee(event.target.value);
              setTraineeError(null);
            }}
            error={traineeError ?? undefined}
          />
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField label="Kind" required options={KIND_OPTIONS} error={errors.kind?.message} {...register('kind')} />
          <SelectField label="Category" required options={CATEGORY_OPTIONS} error={errors.categoryId?.message} {...register('categoryId')} />
        </div>
        <TextField label="Title" required error={errors.title?.message} {...register('title')} />
        <TextAreaField label="Description" rows={2} error={errors.description?.message} {...register('description')} />
        {kind === 'pdf' ? (
          <>
            <StaffField label="PDF file" required={!isEdit} hint={isEdit && resource.file ? `Now: ${resource.file.name} (${formatBytes(resource.file.size)}). Choose a file only to replace it.` : 'A PDF of 25 MB or less.'} error={fileError ?? undefined}>
              {(controlProps) => (
                <input
                  {...controlProps}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="block w-full text-sm text-zinc-700 file:mr-3 file:rounded-md file:border file:border-zinc-300 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-zinc-50"
                  onChange={(event) => {
                    setFile(event.target.files?.[0] ?? null);
                    setFileError(null);
                  }}
                />
              )}
            </StaffField>
            <CheckboxField label="The trainee can download the PDF" hint="Off: the trainee can only view it in the browser." {...register('downloadable')} />
          </>
        ) : (
          <TextField
            label={kind === 'video' ? 'Video link' : 'Web address'}
            required
            type="url"
            placeholder="https://"
            hint={kind === 'video' ? 'A YouTube, Vimeo or company video page.' : 'Any web page the trainee should read.'}
            error={errors.url?.message}
            {...register('url')}
          />
        )}
        <TextAreaField label="Instructions" rows={3} hint="Optional. What the trainee should do with it." error={errors.instructions?.message} {...register('instructions')} />
        <FormError message={errors.root?.server?.message} />
      </form>
    </StaffDialog>
  );
}
