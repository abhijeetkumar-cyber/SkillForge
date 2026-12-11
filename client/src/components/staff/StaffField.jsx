// The ids that link a control to its label, hint and error.
import { useFieldIds } from '@/hooks/useFieldIds';
// cn joins class names.
import { cn } from '@/lib/cn';

/**
 * The frame of one staff form control: label, control, hint and error.
 * children is a function that gets the ids and the aria props for the control:
 *   <StaffField label="Title" error={...}>{(control) => <input {...control} className="sfield" />}</StaffField>
 * Most forms use TextField, TextAreaField and SelectField, which use this frame.
 */
export default function StaffField({ id: idProp, label, hint, error, required = false, className, children }) {
  const { id, hintId, errorId, describedBy } = useFieldIds(idProp, { hint, error });
  // The props every control gets: its id, and the aria attributes for screen readers.
  const control = { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy, 'aria-required': required || undefined };
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-zinc-800">
          {label}
          {/* A star for required fields (aria-required says it to screen readers). */}
          {required && <span className="ml-0.5 text-red-700" aria-hidden="true">*</span>}
        </label>
      )}
      {children(control)}
      {hint && !error && <p id={hintId} className="text-xs text-zinc-500">{hint}</p>}
      {/* role="alert" is not used: the error is linked to the control and read on focus. */}
      {error && <p id={errorId} className="text-xs font-medium text-red-700">{error}</p>}
    </div>
  );
}
