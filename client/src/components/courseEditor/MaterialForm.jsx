// useState keeps the chosen file; useId links the file input to its label.
import { useId, useState } from 'react';
// The form state and the schema bridge.
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The upload icon.
import { Upload } from 'lucide-react';
// The plain kit.
import { CheckboxField, FormError, SelectField, StaffButton, TextAreaField, TextField } from '@/components/staff';
// Put service errors on the form.
import { showServiceError } from '@/components/courseEditor/courseFormValues';
// The material kinds, their words and the file rules.
import { FILE_MATERIAL_KINDS, FILE_RULES, MATERIAL_KIND_LABELS, MATERIAL_KINDS } from '@/constants/courses';
// The size in words.
import { formatBytes } from '@/lib/formatBytes';
// The schema the service checks too.
import { materialSchema } from '@/schemas/courseBuilderSchemas';

// The options of the kind select.
const KIND_OPTIONS = Object.values(MATERIAL_KINDS).map((kind) => ({ value: kind, label: MATERIAL_KIND_LABELS[kind] }));

/** The "accept" hint of the file picker for a kind (the store checks the file again). */
function acceptOf(kind) {
  return FILE_RULES[kind]?.extensions?.join(',') ?? undefined;
}

/**
 * Add a material, or edit one. A new material picks its kind; an edited one keeps it.
 * File kinds: a new material needs a file; an edited one may get a replacement file.
 * onSubmit({ ...values, file }) saves to the draft and may throw an ApiError.
 */
export default function MaterialForm({ material = null, onSubmit, onCancel }) {
  const fileInputId = useId();
  const isNew = !material;
  const { register, handleSubmit, setError, control, formState } = useForm({
    resolver: zodResolver(materialSchema),
    mode: 'onTouched',
    defaultValues: {
      kind: material?.kind ?? MATERIAL_KINDS.PDF,
      title: material?.title ?? '',
      description: material?.description ?? '',
      url: material?.url ?? '',
      text: material?.text ?? '',
      downloadable: material?.downloadable ?? true,
    },
  });
  const { errors, isSubmitting } = formState;
  const kind = useWatch({ control, name: 'kind' });
  const isFileKind = FILE_MATERIAL_KINDS.includes(kind);
  // The chosen file (a new one, or the replacement), and its error.
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const maxBytes = FILE_RULES[kind]?.maxBytes;

  /** Save. A new file material needs a file first. */
  async function submit(values) {
    if (isNew && isFileKind && !file) {
      setFileError('Choose a file to upload.');
      return;
    }
    try {
      await onSubmit({ ...values, file: isFileKind ? file : null });
    } catch (error) {
      // File errors (type, size) have no form field: show them at the file input.
      if (['FILE_TYPE', 'FILE_TOO_LARGE', 'FILE_EMPTY', 'STORAGE_FULL'].includes(error.code)) setFileError(error.message);
      else showServiceError(setError, error);
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
      <FormError message={errors.root?.server?.message} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
        {isNew ? (
          <SelectField label="Type" required options={KIND_OPTIONS} error={errors.kind?.message} {...register('kind', { onChange: () => { setFile(null); setFileError(''); } })} />
        ) : (
          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-medium text-zinc-800">Type</p>
            <p className="sfield bg-zinc-50 text-zinc-700">{MATERIAL_KIND_LABELS[material.kind]}</p>
          </div>
        )}
        <TextField label="Name" required error={errors.title?.message} {...register('title')} />
      </div>
      <TextAreaField label="Description" rows={2} hint="Optional. One line about what it is for." error={errors.description?.message} {...register('description')} />

      {isFileKind && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={fileInputId} className="text-sm font-medium text-zinc-800">
            {isNew ? 'File' : 'Replace the file (optional)'}
            {isNew && <span className="ml-0.5 text-red-700" aria-hidden="true">*</span>}
          </label>
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-dashed border-zinc-300 bg-zinc-50 p-3">
            <Upload className="size-4 text-zinc-500" aria-hidden="true" />
            <input
              id={fileInputId}
              type="file"
              accept={acceptOf(kind)}
              aria-invalid={fileError ? true : undefined}
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setFileError('');
              }}
              className="min-w-0 flex-1 text-sm file:mr-3 file:rounded-md file:border file:border-zinc-300 file:bg-white file:px-2.5 file:py-1.5 file:text-xs file:font-medium"
            />
          </div>
          <p className="text-xs text-zinc-500">
            {file ? `${file.name} · ${formatBytes(file.size)}` : !isNew && material.file ? `Now: ${material.file.name} · ${formatBytes(material.file.size)}` : 'No file chosen.'}
            {maxBytes ? ` Up to ${formatBytes(maxBytes)}.` : ''}
            {!isNew && ' Trainees keep the current file until you publish.'}
          </p>
          {fileError && <p role="alert" className="text-xs font-medium text-red-700">{fileError}</p>}
        </div>
      )}

      {(kind === MATERIAL_KINDS.LINK || kind === MATERIAL_KINDS.VIDEO_LINK) && (
        <TextField label="Link" type="url" required placeholder="https://" error={errors.url?.message} {...register('url')} />
      )}
      {kind === MATERIAL_KINDS.NOTE && <TextAreaField label="Note" rows={6} required error={errors.text?.message} {...register('text')} />}
      {isFileKind && <CheckboxField label="Trainees can download the file" hint="Clear it to allow viewing only." {...register('downloadable')} />}

      <div className="flex flex-wrap gap-2 border-t border-zinc-200 pt-4">
        <StaffButton type="submit" loading={isSubmitting}>{isNew ? 'Add material' : 'Save material'}</StaffButton>
        <StaffButton variant="secondary" onClick={onCancel} disabled={isSubmitting}>Cancel</StaffButton>
      </div>
    </form>
  );
}
