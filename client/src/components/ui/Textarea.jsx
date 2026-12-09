// The shared frame that draws the label, hint and error around the control.
import FormField from '@/components/ui/FormField';
// Our hook that makes unique ids for the textarea, the hint and the error text.
import { useFieldIds } from '@/hooks/useFieldIds';
// cn joins CSS class names and lets later Tailwind classes win over earlier ones.
import { cn } from '@/lib/cn';

/** A labelled multi-line text input. Same props as Input, plus rows. */
export default function Textarea({
  // An optional id from the parent. Renamed, because we make the final "id" below.
  id: idProp,
  // The label text above the box.
  label,
  // Optional help text under the box.
  hint,
  // Optional error message under the box.
  error,
  // true marks the field as required.
  required = false,
  // How many lines of text show at first.
  rows = 4,
  // Extra classes for the outer frame.
  className,
  // Extra classes for the <textarea> itself.
  textareaClassName,
  // React 19 passes ref as a normal prop. react-hook-form uses it to read the value.
  ref,
  // Everything else (name, onChange, placeholder) goes to the <textarea>.
  ...props
}) {
  // Get the ids that link the textarea to its hint and error for screen readers.
  const { id, hintId, errorId, describedBy } = useFieldIds(idProp, { hint, error });

  // Wrap the textarea in the shared frame and hand it the label, hint and error.
  return (
    <FormField
      id={id}
      label={label}
      hint={hint}
      hintId={hintId}
      error={error}
      errorId={errorId}
      required={required}
      className={className}
    >
      {/* The real multi-line box. */}
      {/* aria-required, aria-invalid and aria-describedby tell screen readers it is required, */}
      {/* if the value is wrong, and which hint and error text belong to it. */}
      {/* "field" is our shared input style. min-h-24 sets a 96px minimum height, */}
      {/* and resize-y lets the user drag it taller but not wider. */}
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn('field min-h-24 resize-y', textareaClassName)}
        {...props}
      />
    </FormField>
  );
}
