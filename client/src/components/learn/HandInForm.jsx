// useId makes the id of the file field.
import { useId } from 'react';
// The form state and the schema bridge.
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// zod describes the hand-in.
import { z } from 'zod';
// UI kit parts.
import { Alert, Input, Textarea } from '@/components/ui';
// The shortest written answer.
import { ASSIGNMENT_MIN_CHARACTERS } from '@/constants/learning';
// The hand-in formats.
import { SUBMISSION_FORMATS } from '@/constants/courses';
// The file store: the trainee's file is stored first, then its id goes with the hand-in.
import { saveFile } from '@/services/fileStorageService';

/** The schema of a hand-in in the allowed formats: at least one part; a written answer only when it is the only format. */
function handInSchema(formats) {
  return z
    .object({
      text: z.string().trim().max(5000, 'Use 5000 characters or fewer.').default(''),
      link: z.string().trim().max(500, 'Use 500 characters or fewer.').default(''),
      // The chosen file (a FileList from the file input).
      file: z.any().optional(),
    })
    .superRefine((values, context) => {
      const hasFile = values.file?.length > 0;
      if (!values.text && !values.link && !hasFile) {
        const field = formats.includes(SUBMISSION_FORMATS.TEXT) ? 'text' : formats.includes(SUBMISSION_FORMATS.LINK) ? 'link' : 'file';
        context.addIssue({ code: 'custom', message: formats.length === 1 && formats[0] === SUBMISSION_FORMATS.TEXT ? `Write at least ${ASSIGNMENT_MIN_CHARACTERS} characters.` : 'Hand in your work: write an answer, add a link or upload a file.', path: [field] });
      }
      if (values.text && values.text.length < ASSIGNMENT_MIN_CHARACTERS) {
        context.addIssue({ code: 'custom', message: `Write at least ${ASSIGNMENT_MIN_CHARACTERS} characters.`, path: ['text'] });
      }
      if (values.link && !/^https?:\/\/\S+\.\S+/.test(values.link)) {
        context.addIssue({ code: 'custom', message: 'Enter a full link that starts with https://.', path: ['link'] });
      }
    });
}

/**
 * The hand-in form of an assignment or a practical task (the page's action bar sends it with form={formId}).
 * It shows only the formats the trainer allowed: a written answer, a link, a file. A file is stored in
 * the file store first; the service then checks that the trainee uploaded it.
 * onSubmit(evidence) returns the service result; it may throw an ApiError (shown next to its field).
 */
export default function HandInForm({ formId, formats, disabled, onSubmit }) {
  const fileId = useId();
  const { register, handleSubmit, setError, control, formState: { errors } } = useForm({
    resolver: zodResolver(handInSchema(formats)),
    mode: 'onTouched',
    defaultValues: { text: '', link: '' },
  });
  // The length of the written answer, shown under the box.
  const textLength = (useWatch({ control, name: 'text' }) ?? '').trim().length;

  /** Store the file (when there is one), then send the hand-in. */
  async function submit(values) {
    try {
      const file = values.file?.[0];
      const stored = file ? await saveFile(file, 'file') : null;
      await onSubmit({ text: values.text || undefined, link: values.link || undefined, fileId: stored?.id });
    } catch (error) {
      if (['text', 'link', 'file'].includes(error.field)) setError(error.field, { message: error.message });
      else setError('root.server', { message: error.message });
    }
  }

  return (
    <form id={formId} noValidate onSubmit={handleSubmit(submit)} className="flex flex-col gap-4">
      {errors.root?.server && <Alert variant="error">{errors.root.server.message}</Alert>}
      <fieldset disabled={disabled} className="flex flex-col gap-4">
        <legend className="sr-only">Your hand-in</legend>
        {formats.includes(SUBMISSION_FORMATS.TEXT) && (
          <Textarea label="Your answer" rows={8} hint={`${textLength} characters. Write at least ${ASSIGNMENT_MIN_CHARACTERS}.`} error={errors.text?.message} {...register('text')} />
        )}
        {formats.includes(SUBMISSION_FORMATS.LINK) && (
          <Input label="Link to your work" type="url" inputMode="url" placeholder="https://github.com/…" hint="A repository, a sandbox or a shared document." error={errors.link?.message} {...register('link')} />
        )}
        {formats.includes(SUBMISSION_FORMATS.FILE) && (
          <div className="flex flex-col gap-1">
            <label htmlFor={fileId} className="text-sm font-medium text-slate-900">Upload a file</label>
            <input
              id={fileId}
              type="file"
              aria-describedby={`${fileId}-hint`}
              aria-invalid={errors.file ? 'true' : undefined}
              className="block w-full cursor-pointer rounded-xl border border-dashed border-slate-300 bg-white p-2.5 text-sm text-slate-700 transition-colors duration-150 file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-forest-100 file:px-4 file:py-1.5 file:text-sm file:font-medium file:text-forest-900 hover:border-forest-700/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
              {...register('file')}
            />
            <p id={`${fileId}-hint`} className="text-xs text-slate-600">A PDF, a document or a ZIP, up to 50 MB.</p>
            {errors.file && <p className="text-sm font-medium text-red-700">{errors.file.message}</p>}
          </div>
        )}
      </fieldset>
    </form>
  );
}
