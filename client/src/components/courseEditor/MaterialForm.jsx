// useState keeps the chosen file.
import { useState } from 'react';
// The form state and the schema bridge.
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The plain kit.
import { CheckboxField, FormError, SelectField, StaffButton, StaffFilePicker, TextAreaField, TextField } from '@/components/staff';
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
        // The file: a drop area with "Choose a file" (the shared picker in the staff look).
        // An edited material shows its stored file until a new one is chosen.
        <StaffFilePicker
          label={isNew ? 'File' : 'Replace the file (optional)'}
          required={isNew}
          accept={acceptOf(kind)}
          hint={[maxBytes ? `Up to ${formatBytes(maxBytes)}.` : '', !isNew ? 'Trainees keep the current file until you publish.' : ''].filter(Boolean).join(' ') || undefined}
          error={fileError || undefined}
          file={file ?? (!isNew ? material.file : null)}
          status={file ? 'selected' : 'stored'}
          disabled={isSubmitting}
          onSelect={(chosen) => {
            setFile(chosen);
            setFileError('');
          }}
        />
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
