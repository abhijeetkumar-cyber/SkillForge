// useId makes a unique id, used to link the radio to its description.
import { useId } from 'react';
// A circle with a check mark, shown in the corner of the selected card.
import { CircleCheck } from 'lucide-react';
// cn joins CSS class names and lets later Tailwind classes win over earlier ones.
import { cn } from '@/lib/cn';

/**
 * One option of a radio group, drawn as a selectable card.
 * Put several in a <fieldset> with a <legend>, all with the same name:
 *   <RadioCard value="b" label="Option B" description="..." {...register('answer')} />
 *
 * The real <input type="radio"> stays in the page (visually hidden), so the
 * keyboard (Tab, arrow keys, Space) and screen readers work as normal.
 */
export default function RadioCard({ id: idProp, label, description, icon: Icon, className, ref, ...props }) {
  // A unique id, in case the parent did not pass one.
  const generatedId = useId();
  // Use the parent's id if given, otherwise the generated one.
  const id = idProp ?? generatedId;
  // The description gets an id based on the radio id, but only when there is a description.
  const descriptionId = description ? `${id}-description` : undefined;

  // The whole card is a <label>, so clicking anywhere on it selects the radio.
  // The classes are split into groups:
  //   1. the basic card: a row with a border, rounded corners and padding (extra on the right for the check icon).
  //   2. a brand border on mouse hover.
  //   3. has-checked: when the radio inside is selected, use a brand border, a light brand background and a thin outline.
  //   4. has-focus-visible: when the radio inside has keyboard focus, draw an outline around the whole card.
  //   5. has-disabled: when the radio is disabled, fade the card and show a "not allowed" cursor.
  return (
    <label
      htmlFor={id}
      className={cn(
        'relative flex cursor-pointer gap-3 rounded-xl border border-slate-300 bg-white p-4 pr-10 transition-colors',
        'hover:border-brand-300',
        'has-checked:border-brand-600 has-checked:bg-brand-50 has-checked:ring-1 has-checked:ring-brand-600',
        'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-600',
        'has-disabled:cursor-not-allowed has-disabled:opacity-60',
        className,
      )}
    >
      {/* The real radio button. */}
      {/* sr-only hides it visually but keeps it for the keyboard and screen readers. */}
      {/* "peer" lets the sibling elements after it change style with peer-checked:* classes. */}
      {/* aria-describedby makes screen readers read the description after the label. */}
      <input ref={ref} id={id} type="radio" aria-describedby={descriptionId} className="peer sr-only" {...props} />
      {/* The optional icon in a grey square. When the radio is selected (peer-checked), */}
      {/* the square turns brand coloured and the icon turns white. */}
      {Icon && (
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600 transition-colors peer-checked:bg-brand-600 peer-checked:text-white">
          {/* Decoration only, hidden from screen readers. */}
          <Icon className="size-5" aria-hidden="true" />
        </span>
      )}
      {/* The text column. min-w-0 lets long text wrap instead of stretching the card. */}
      <span className="min-w-0">
        {/* The label text in bold. block puts it on its own line. */}
        <span className="block text-sm font-semibold text-slate-900">{label}</span>
        {/* The optional description under the label. */}
        {description && (
          <span id={descriptionId} className="mt-0.5 block text-sm text-slate-600">
            {description}
          </span>
        )}
      </span>
      {/* The check mark in the top right corner. It is transparent (opacity-0) */}
      {/* and fades in when the radio is selected (peer-checked:opacity-100). */}
      <CircleCheck
        className="absolute top-3 right-3 size-5 text-brand-600 opacity-0 transition-opacity peer-checked:opacity-100"
        aria-hidden="true"
      />
    </label>
  );
}
