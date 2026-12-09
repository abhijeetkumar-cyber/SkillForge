// A down arrow icon, drawn on top of the select box.
import { ChevronDown } from 'lucide-react';
// The shared frame that draws the label, hint and error around the control.
import FormField from '@/components/ui/FormField';
// Our hook that makes unique ids for the select, the hint and the error text.
import { useFieldIds } from '@/hooks/useFieldIds';
// cn joins CSS class names and lets later Tailwind classes win over earlier ones.
import { cn } from '@/lib/cn';

/**
 * A labelled native <select>.
 *   <Select label="Category" placeholder="Choose a category"
 *           options={[{ value: 'web', label: 'Web Development' }]} {...register('category')} />
 */
export default function Select({
  // An optional id from the parent. Renamed, because we make the final "id" below.
  id: idProp,
  // The label text above the select.
  label,
  // Optional help text under the select.
  hint,
  // Optional error message under the select.
  error,
  // true marks the field as required.
  required = false,
  // The choices, as a list of { value, label, disabled } objects. Empty by default.
  options = [],
  // Optional grey first line like "Choose a category".
  placeholder,
  // Extra classes for the outer frame.
  className,
  // Extra classes for the <select> itself.
  selectClassName,
  // Extra <option> elements written by hand, added after the options list.
  children,
  // React 19 passes ref as a normal prop. react-hook-form uses it to read the value.
  ref,
  // Everything else (name, onChange, defaultValue) goes to the <select>.
  ...props
}) {
  // Get the ids that link the select to its hint and error for screen readers.
  const { id, hintId, errorId, describedBy } = useFieldIds(idProp, { hint, error });

  // Wrap the select in the shared frame and hand it the label, hint and error.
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
      {/* relative lets the arrow icon be placed on top of the select with absolute. */}
      <div className="relative">
        {/* The real select box. */}
        {/* aria-required, aria-invalid and aria-describedby tell screen readers it is required, */}
        {/* if the value is wrong, and which hint and error text belong to it. */}
        {/* "field" is our shared input style. appearance-none removes the browser's own arrow, */}
        {/* and pr-10 leaves room on the right for our arrow icon. */}
        <select
          ref={ref}
          id={id}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn('field cursor-pointer appearance-none pr-10', selectClassName)}
          {...props}
        >
          {/* The placeholder line. value="" means "nothing chosen", and disabled stops the user picking it. */}
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {/* One <option> per item in the options list. */}
          {/* key helps React track each option when the list changes. */}
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
          {/* Any hand written options from the parent. */}
          {children}
        </select>
        {/* Our arrow icon, centred vertically on the right. */}
        {/* pointer-events-none lets clicks pass through to the select underneath. */}
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-slate-500"
          aria-hidden="true"
        />
      </div>
    </FormField>
  );
}
