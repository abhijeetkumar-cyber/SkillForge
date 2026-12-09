// A circle with "!" in it, shown next to the error text.
import { CircleAlert } from 'lucide-react';
// Our hook that makes unique ids for the input, the hint and the error text.
import { useFieldIds } from '@/hooks/useFieldIds';
// cn joins CSS class names and lets later Tailwind classes win over earlier ones.
import { cn } from '@/lib/cn';

/**
 * A checkbox with a clickable label, an optional description and an error.
 *   <Checkbox label="Remember me" {...register('remember')} />
 *
 * Props:
 *   id:          an optional id. Renamed to idProp, because we make our own "id" below.
 *   label:       the text next to the box.
 *   description: optional smaller text under the label.
 *   error:       optional error message.
 *   className:   extra classes for the outer wrapper.
 *   ref:         passed to the real <input>, which react-hook-form needs.
 *   ...props:    everything else (name, onChange, checked) goes to the <input>.
 */
export default function Checkbox({ id: idProp, label, description, error, className, ref, ...props }) {
  // Get the ids. describedBy is a space separated list of the error id and the hint id
  // (only the ones that are shown), ready for aria-describedby.
  const { id, hintId, errorId, describedBy } = useFieldIds(idProp, { hint: description, error });

  // The outer wrapper stacks the checkbox row and the error in a column.
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {/* A row: the box on the left, the text on the right, lined up at the top. */}
      <div className="flex items-start gap-3">
        {/* The real checkbox. */}
        {/* id links it to the <label> below, so clicking the label ticks the box. */}
        {/* aria-invalid tells screen readers the value has a problem when there is an error. */}
        {/* aria-describedby makes screen readers read the description and error after the label. */}
        {/* The classes size the box, colour the tick with the brand colour (accent-*) and draw */}
        {/* a clear outline when it is focused with the keyboard (focus-visible), not with the mouse. */}
        <input
          ref={ref}
          id={id}
          type="checkbox"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className="mt-0.5 size-4 shrink-0 cursor-pointer accent-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          {...props}
        />
        {/* The text column. */}
        <div className="text-sm">
          {/* htmlFor is the JSX name for the HTML "for" attribute. It points at the checkbox id. */}
          <label htmlFor={id} className="cursor-pointer font-medium text-slate-700">
            {label}
          </label>
          {/* The optional description. Its id matches the aria-describedby on the input. */}
          {description && (
            <p id={hintId} className="text-slate-500">
              {description}
            </p>
          )}
        </div>
      </div>
      {/* The optional error: a red icon and red text. Its id is in aria-describedby too. */}
      {error && (
        <p id={errorId} className="flex items-start gap-1.5 text-xs font-medium text-red-600">
          {/* The icon is decoration only, so it is hidden from screen readers. */}
          <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}
