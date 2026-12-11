// cn joins class names.
import { cn } from '@/lib/cn';

// The colours of each tone: a light background with a darker text (each about 5:1 or more).
const TONES = {
  neutral: 'border-zinc-200 bg-zinc-100 text-zinc-700',
  green: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  amber: 'border-amber-200 bg-amber-50 text-amber-800',
  red: 'border-red-200 bg-red-50 text-red-800',
  blue: 'border-sky-200 bg-sky-50 text-sky-800',
};

/** A small status label, like "Published" or "Unpublished changes". */
export default function Tag({ tone = 'neutral', className, children }) {
  return <span className={cn('inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap', TONES[tone], className)}>{children}</span>;
}
