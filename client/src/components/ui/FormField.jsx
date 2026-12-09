// A circle with "!" in it, shown next to the error text.
import { CircleAlert } from 'lucide-react';
// cn joins CSS class names and lets later Tailwind classes win over earlier ones.
import { cn } from '@/lib/cn';

/**
 * The frame around one form control: label, control, hint and error.
 * Input, Textarea and Select use it, so every field in the app looks the same.
 *
 * Props:
 *   id:        the id of the control, so the label can point at it.
 *   label:     the label text.
 *   hint:      optional help text under the control.
 *   hintId:    the id to put on the hint, so the control can reference it.
 *   error:     optional error message.
 *   errorId:   the id to put on the error.
 *   required:  true shows a red star after the label.
 *   className: extra classes for the wrapper.
 *   children:  the control itself (an <input>, <textarea> or <select>).
 */
export default function FormField({ id, label, hint, hintId, error, errorId, required = false, className, children }) {
  // A column with a small gap between label, control, hint and error.
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {/* The label, only when one was given. htmlFor links it to the control, */}
      {/* so clicking the label focuses the control and screen readers read it as the control name. */}
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-slate-700">
          {label}
          {/* A red star for required fields. aria-hidden hides it from screen readers, */}
          {/* because the control itself says "required" through aria-required. */}
          {required && (
            <span className="ml-0.5 text-red-600" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}

      {/* The control passed in by the parent component. */}
      {children}

      {/* The optional hint in small grey text. Its id is used by aria-describedby on the control. */}
      {hint && (
        <p id={hintId} className="text-xs text-slate-500">
          {hint}
        </p>
      )}

      {/* The optional error in small red text with an icon. Its id is used by aria-describedby too. */}
      {error && (
        <p id={errorId} className="flex items-start gap-1.5 text-xs font-medium text-red-600">
          {/* Decoration only, hidden from screen readers. */}
          <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}
