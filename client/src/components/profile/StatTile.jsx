// cn joins CSS class names and skips empty ones.
import { cn } from '@/lib/cn';

// The colours of the icon circle for each "tone" (the landing palette; each icon keeps 4.5:1 or more).
const TONES = {
  // Soft sage, for plain numbers.
  neutral: 'bg-forest-100 text-forest-700',
  // Emerald, for numbers in progress.
  brand: 'bg-forest-700 text-white',
  // Champagne gold, for good numbers like "Completed".
  success: 'bg-gold-500 text-forest-950',
  // Light red, for numbers that need action like "Overdue".
  danger: 'bg-red-100 text-red-800',
  // Soft gold with a gold edge, for awards like certificates.
  award: 'bg-gold-200 text-gold-700',
};

/**
 * One number with its label, on a white card. Use it inside a <dl>: the label is the <dt>
 * and the number is the <dd>, so screen readers read them as a pair.
 */
// label: the text above the number. value: the number. hint: an optional small text under it.
// "icon: Icon" renames the prop, so JSX can use it as a component. tone defaults to "neutral".
export default function StatTile({ label, value, hint, icon: Icon, tone = 'neutral', className }) {
  // A small white card (index.css card). cn() adds the parent's classes at the end.
  return (
    <div className={cn('card flex items-start gap-3 p-3 sm:p-4', className)}>
      {/* The icon badge, only when an icon was passed. TONES[tone] picks its colour. */}
      {Icon && (
        <span className={cn('grid size-11 shrink-0 place-items-center rounded-full', TONES[tone])}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
      )}
      {/* The text part. min-w-0 lets long labels wrap inside the flex row. */}
      <div className="min-w-0">
        {/* The label (dt) and the big number (dd) in the editorial serif. */}
        {/* tabular-nums gives all digits the same width. */}
        <dt className="text-sm font-medium text-slate-600">{label}</dt>
        <dd className="font-serif text-3xl leading-tight text-forest-900 tabular-nums">{value}</dd>
        {/* The optional hint, as a second dd for the same label. */}
        {hint && <dd className="text-xs text-slate-500">{hint}</dd>}
      </div>
    </div>
  );
}
