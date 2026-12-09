// useId creates a unique id that stays the same on every render of this component.
import { useId } from 'react';

/**
 * Create the ids that connect a form control to its label, hint and error,
 * so a screen reader reads all three when the control gets focus.
 */
// idProp: an id the parent passed in, if any.
// hint and error: the hint text and the error text, if any. Both are optional.
export function useFieldIds(idProp, { hint, error } = {}) {
  // A unique id from React, used when the parent did not pass one.
  const generatedId = useId();
  // Prefer the id from the parent. "??" falls back only when idProp is null or undefined.
  const id = idProp ?? generatedId;
  // The hint gets its own id, but only when there is a hint to show.
  const hintId = hint ? `${id}-hint` : undefined;
  // The error message gets its own id, but only when there is an error.
  const errorId = error ? `${id}-error` : undefined;
  // aria-describedby takes a list of ids separated by spaces.
  // filter(Boolean) drops the undefined ids. An empty string becomes undefined,
  // so React leaves the attribute out completely.
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  // Return all ids, so the field component can put them on the right elements.
  return { id, hintId, errorId, describedBy };
}
