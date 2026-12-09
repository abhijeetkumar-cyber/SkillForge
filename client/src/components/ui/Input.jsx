// The shared frame that draws the label, hint and error around the input.
import FormField from '@/components/ui/FormField';
// Our hook that makes unique ids for the input, the hint and the error text.
import { useFieldIds } from '@/hooks/useFieldIds';
// cn joins CSS class names and lets later Tailwind classes win over earlier ones.
import { cn } from '@/lib/cn';

/**
 * A labelled text input. Works with react-hook-form:
 *   <Input label="Email" type="email" error={errors.email?.message} {...register('email')} />
 *
 * leftIcon:      an icon component shown inside the field on the left (not clickable).
 * endAdornment:  an element shown inside the field on the right, such as a button.
 */
export default function Input({
  // An optional id from the parent. Renamed, because we make the final "id" below.
  id: idProp,
  // The label text above the input.
  label,
  // Optional help text under the input.
  hint,
  // Optional error message under the input.
  error,
  // true marks the field as required (red star and aria-required).
  required = false,
  // An icon component. Renamed with a capital letter so JSX can render it.
  leftIcon: LeftIcon,
  // An element to place inside the right edge, like the show password button.
  endAdornment,
  // The input type: "text", "email", "password", "number" and so on.
  type = 'text',
  // Extra classes for the outer frame.
  className,
  // Extra classes for the <input> itself.
  inputClassName,
  // React 19 passes ref as a normal prop. react-hook-form uses it to read the value.
  ref,
  // Everything else (name, onChange, onBlur, placeholder) goes to the <input>.
  ...props
}) {
  // Get the ids that link the input to its hint and error for screen readers.
  const { id, hintId, errorId, describedBy } = useFieldIds(idProp, { hint, error });

  // Wrap the input in the shared frame and hand it the label, hint and error.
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
      {/* relative lets the icon and the adornment be placed on top of the input with absolute. */}
      <div className="relative">
        {/* The optional left icon. */}
        {/* pointer-events-none lets clicks pass through to the input underneath. */}
        {/* absolute, top-1/2 and -translate-y-1/2 centre it vertically, 12px from the left edge. */}
        {LeftIcon && (
          <LeftIcon
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
        )}
        {/* The real input. */}
        {/* aria-required tells screen readers the field must be filled in. */}
        {/* aria-invalid tells them the value is wrong. It also turns the border red through the "field" class. */}
        {/* aria-describedby makes them read the error and hint after the label. */}
        {/* "field" is our shared input style from index.css. Extra left or right padding */}
        {/* is added when an icon or adornment sits inside, so the text does not go under them. */}
        <input
          ref={ref}
          id={id}
          type={type}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn('field', LeftIcon && 'pl-9', endAdornment && 'pr-12', inputClassName)}
          {...props}
        />
        {/* The optional right side element, pinned to the right edge and centred vertically. */}
        {endAdornment && <div className="absolute inset-y-0 right-0 flex items-center pr-1.5">{endAdornment}</div>}
      </div>
    </FormField>
  );
}
