// clsx builds one class string from strings, conditions, arrays and objects.
import { clsx } from 'clsx';
// twMerge removes Tailwind classes that fight each other, keeping the last one.
import { twMerge } from 'tailwind-merge';

/**
 * Join class names, then remove Tailwind classes that conflict.
 *
 * clsx handles conditions:   cn('btn', isActive && 'btn-primary')
 * twMerge keeps the last of two conflicting utilities:
 *   cn('px-4 py-2', 'px-8')  ->  'py-2 px-8'
 */
// "...inputs" collects every argument into one array, so cn accepts any number of them.
export function cn(...inputs) {
  // First clsx joins the inputs and drops false, null and undefined values.
  // Then twMerge removes the conflicts. The result is one clean class string.
  return twMerge(clsx(inputs));
}
