// useId links the box to its label.
import { useId } from 'react';
// cn joins class names.
import { cn } from '@/lib/cn';

/** A checkbox with its label on the right, and an optional hint under the label. */
export default function CheckboxField({ label, hint, className, ref, ...props }) {
  const id = useId();
  return (
    <div className={cn('flex items-start gap-2.5', className)}>
      {/* accent-color paints the native box in the brand green. */}
      <input ref={ref} id={id} type="checkbox" {...props} className="mt-0.5 size-4 shrink-0 rounded border-zinc-300 accent-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700" />
      <label htmlFor={id} className="text-sm text-zinc-800">
        {label}
        {hint && <span className="block text-xs text-zinc-500">{hint}</span>}
      </label>
    </div>
  );
}
