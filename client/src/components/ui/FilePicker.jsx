// useRef points at the real file input; useState keeps the drag state and a refused drop.
import { useRef, useState } from 'react';
// The icons: upload, a file, a check (ready), the error mark, the loader and the remove bin.
import { AlertCircle, CheckCircle2, FileText, LoaderCircle, Trash2, Upload } from 'lucide-react';
// The ids that link the input to its label, hint and error.
import { useFieldIds } from '@/hooks/useFieldIds';
// cn joins class names; later Tailwind classes win.
import { cn } from '@/lib/cn';
// The size in words ("2.4 MB").
import { formatBytes } from '@/lib/formatBytes';

/**
 * The two looks. Both use only colour tokens (no colour values); the shapes are
 * the ones of each kit (learner: round and soft; staff: square corners, no motion).
 * zone: the drop area. button: the "Choose a file" look. icon: the small square of the upload icon.
 */
const LOOKS = {
  learner: {
    label: 'text-sm font-medium text-slate-900',
    zone: 'rounded-2xl border-2 border-dashed border-slate-300 bg-white',
    zoneHover: 'hover:border-forest-700/60 hover:bg-forest-100/40',
    zoneDrag: 'border-solid border-forest-700 bg-forest-100/60',
    zoneError: 'border-red-600 bg-red-50/40',
    focus: 'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-gold-500',
    icon: 'bg-forest-100 text-forest-700',
    title: 'text-slate-900',
    text: 'text-slate-600',
    button: 'btn btn-secondary px-3 py-1.5 text-xs',
    ghost: 'btn btn-ghost px-3 py-1.5 text-xs',
    ready: 'text-forest-700',
    hint: 'text-xs text-slate-600',
  },
  staff: {
    label: 'text-sm font-medium text-zinc-800',
    zone: 'rounded-md border border-dashed border-zinc-300 bg-zinc-50',
    zoneHover: 'hover:border-emerald-700/60 hover:bg-emerald-50',
    zoneDrag: 'border-solid border-emerald-700 bg-emerald-50',
    zoneError: 'border-red-600 bg-red-50/50',
    focus: 'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-emerald-700',
    icon: 'bg-white text-emerald-700 border border-zinc-200',
    title: 'text-zinc-900',
    text: 'text-zinc-600',
    button: 'sbtn sbtn-secondary px-2.5 py-1.5 text-xs',
    ghost: 'sbtn sbtn-ghost px-2.5 py-1.5 text-xs',
    ready: 'text-emerald-700',
    hint: 'text-xs text-zinc-500',
  },
};

/** true when a dropped file fits the accept list (".pdf,.png", "image/*", "application/pdf"). No list: every file. */
function fitsAccept(file, accept) {
  if (!accept) return true;
  const name = file.name.toLowerCase();
  const type = (file.type || '').toLowerCase();
  return accept
    .split(',')
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean)
    .some((rule) => {
      // ".pdf": the end of the name.
      if (rule.startsWith('.')) return name.endsWith(rule);
      // "image/*": the first part of the type.
      if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1));
      // "application/pdf": the whole type.
      return type === rule;
    });
}

/**
 * A file field with a drop area: click "Choose a file" (or press Space or Enter on it) to open the
 * browser's file window, or drag a file onto the area. It replaces the browser's own "Choose File" button.
 *
 * The real <input type="file"> stays in the page (visually hidden), so the keyboard, screen readers and the
 * browser's file window work as normal; a drop puts the file into that same input and sends its normal
 * "change" event, so a form library (react-hook-form register) and onSelect both get it.
 *
 * Props:
 *   label, required, hint (types and size), error: the frame of the field
 *   accept: the types the window shows (the server checks the file again)
 *   onSelect(file | null, event): a file was chosen, or the choice was removed
 *   file: the file to show ({ name, size }): the chosen one, or the stored one
 *   status: "selected" (ready to save), "stored" (saved already) or "uploading"
 *   onRemove: the Remove button; without it, Remove only clears the choice in the field
 *   removeLabel, chooseLabel, replaceLabel: the words of the buttons
 *   uploadingText: the words while status is "uploading" (default "Uploading…")
 *   disabled: no choice and no drop
 *   inputProps: extra props for the input (for example the result of register('file'))
 *   look: "learner" (the trainee pages, default) or "staff" (the workspace)
 *   children: extra content inside the file row (for example a Preview button)
 */
export default function FilePicker({
  id: idProp,
  label,
  required = false,
  hint,
  error,
  accept,
  onSelect,
  file = null,
  status = 'selected',
  onRemove,
  removeLabel = 'Remove',
  chooseLabel = 'Choose a file',
  replaceLabel = 'Replace',
  uploadingText = 'Uploading…',
  disabled = false,
  inputProps = {},
  look = 'learner',
  className,
  children,
}) {
  const styles = LOOKS[look] ?? LOOKS.learner;
  // A dropped file of the wrong type: its message shows like an error, until the next choice.
  const [dropError, setDropError] = useState('');
  const shownError = dropError || error;
  const { id, hintId, errorId, describedBy } = useFieldIds(idProp, { hint, error: shownError });
  // true while a file is dragged over the area (the area shows "Drop the file").
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);
  const uploading = status === 'uploading';
  // No choice while an upload runs.
  const locked = disabled || uploading;
  // The parts of register('file') that this component also needs (its ref and its change handler).
  const { ref: registerRef, onChange: inputOnChange, ...restInputProps } = inputProps;

  /** Both refs on the input: this component's and the form library's. */
  function setInputRef(node) {
    inputRef.current = node;
    if (typeof registerRef === 'function') registerRef(node);
    else if (registerRef) registerRef.current = node;
  }

  /** The input changed (the file window, a drop or Remove). */
  function handleChange(event) {
    setDropError('');
    inputOnChange?.(event);
    onSelect?.(event.target.files?.[0] ?? null, event);
  }

  /** Puts files into the real input and sends its "change" event, like the file window does. */
  function putInInput(files) {
    const input = inputRef.current;
    if (!input) return;
    input.files = files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /** Remove: the parent's action (for example delete the stored image), or clear the choice in the field. */
  function handleRemove() {
    if (onRemove) {
      onRemove();
      return;
    }
    const empty = new DataTransfer();
    putInInput(empty.files);
  }

  // The drag events of the drop area. preventDefault lets the area take the drop (else the browser opens the file).
  function handleDragOver(event) {
    event.preventDefault();
    if (locked) return;
    event.dataTransfer.dropEffect = 'copy';
    setDragging(true);
  }
  function handleDragLeave(event) {
    // Moving onto a child of the area is not leaving it.
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setDragging(false);
  }
  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    if (locked) return;
    const dropped = event.dataTransfer.files?.[0];
    if (!dropped) return;
    if (!fitsAccept(dropped, accept)) {
      setDropError(`${dropped.name} is not a file type this field takes.${hint ? ` ${hint}` : ''}`);
      return;
    }
    // One file only: the first one dropped.
    const one = new DataTransfer();
    one.items.add(dropped);
    putInInput(one.files);
  }

  // The words under the file name: its size and its state (in words, not only a colour).
  const stateText = uploading ? uploadingText : status === 'stored' ? 'Uploaded' : 'Ready to save';

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label id={`${id}-label`} htmlFor={id} className={styles.label}>
          {label}
          {/* A star for a required field (aria-required says it to screen readers). */}
          {required && <span className="ml-0.5 text-red-700" aria-hidden="true">*</span>}
        </label>
      )}

      {/* The drop area. The outline shows when the hidden input has keyboard focus. */}
      <div
        onDragOver={handleDragOver}
        onDragEnter={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        aria-busy={uploading || undefined}
        className={cn(
          // The learner look fades its colours on hover; the staff look has no motion.
          'relative',
          look === 'learner' && 'transition-colors',
          styles.zone,
          styles.focus,
          !locked && !file && styles.zoneHover,
          dragging && styles.zoneDrag,
          shownError && !dragging && styles.zoneError,
          disabled && 'cursor-not-allowed opacity-60',
        )}
      >
        {/* The real file input: hidden on screen, used by the keyboard, screen readers and the drop. */}
        <input
          {...restInputProps}
          ref={setInputRef}
          id={id}
          type="file"
          accept={accept}
          disabled={locked}
          aria-invalid={shownError ? true : undefined}
          aria-describedby={describedBy}
          // The field's name is its label only (the drop area and the buttons are labels of the input too).
          aria-labelledby={label ? `${id}-label` : undefined}
          aria-required={required || undefined}
          onChange={handleChange}
          className="sr-only"
        />

        {file ? (
          // A chosen or stored file: its name, size and state, then Replace and Remove.
          <div className="flex flex-wrap items-center gap-3 p-3">
            <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg', styles.icon)} aria-hidden="true">
              {uploading ? <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" /> : <FileText className="size-5" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn('truncate text-sm font-medium', styles.title)} title={file.name}>{file.name}</p>
              {/* role="status": screen readers read "Uploading…" and "Uploaded" when they change. */}
              <p role="status" className={cn('flex flex-wrap items-center gap-x-1.5 text-xs', styles.text)}>
                {Number.isFinite(file.size) && <span>{formatBytes(file.size)}</span>}
                {Number.isFinite(file.size) && <span aria-hidden="true">·</span>}
                <span className={cn('inline-flex items-center gap-1 font-medium', !uploading && styles.ready)}>
                  {!uploading && <CheckCircle2 className="size-3.5" aria-hidden="true" />}
                  {stateText}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {children}
              {/* Replace: a label of the same input, so it opens the browser's file window. */}
              {!locked && (
                <label htmlFor={id} className={cn(styles.button, 'cursor-pointer')}>
                  <Upload className="size-4" aria-hidden="true" />
                  {replaceLabel}
                </label>
              )}
              {!locked && (onRemove || status === 'selected') && (
                <button type="button" onClick={handleRemove} className={styles.ghost}>
                  <Trash2 className="size-4" aria-hidden="true" />
                  {removeLabel}
                </button>
              )}
            </div>
          </div>
        ) : (
          // No file yet: the whole area is a label of the input, so a click anywhere opens the file window.
          <label
            htmlFor={id}
            className={cn('flex flex-col items-center gap-2 px-4 py-6 text-center sm:flex-row sm:text-left', locked ? 'cursor-not-allowed' : 'cursor-pointer')}
          >
            <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg', styles.icon)} aria-hidden="true">
              {uploading ? <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" /> : <Upload className="size-5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn('block text-sm font-medium', styles.title)}>
                {uploading ? uploadingText : dragging ? 'Drop the file to add it' : 'Drag a file here, or choose one'}
              </span>
              {hint && <span className={cn('block text-xs', styles.text)} aria-hidden="true">{hint}</span>}
            </span>
            {!uploading && (
              <span className={cn(styles.button, locked && 'pointer-events-none opacity-50')} aria-hidden="true">
                {chooseLabel}
              </span>
            )}
          </label>
        )}
      </div>

      {/* The hint is linked to the input (aria-describedby). With no file it also shows inside the area. */}
      {hint && !shownError && <p id={hintId} className={cn(styles.hint, !file && 'sr-only')}>{hint}</p>}
      {/* The error: an icon and words, not only a red colour. */}
      {shownError && (
        <p id={errorId} role="alert" className="flex items-start gap-1.5 text-xs font-medium text-red-700">
          <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          {shownError}
        </p>
      )}
    </div>
  );
}
