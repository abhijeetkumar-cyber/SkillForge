// cn joins CSS class names and skips empty ones.
import { cn } from '@/lib/cn';

// The colour of the icon badge for each "tone". The icon is always ink, so it stays easy to see.
// The look matches the StatSticker of the world pages: a light colour inside an ink outline.
const TONES = {
  // Warm parchment, for plain numbers.
  neutral: 'bg-sand-100',
  // Soft sky blue, for numbers in progress.
  brand: 'bg-sky-200',
  // Fresh grass green, for good numbers like "Completed".
  success: 'bg-grass-300',
  // Light red, for numbers that need action like "Overdue".
  danger: 'bg-red-200',
  // Sunny gold, for awards like certificates.
  award: 'bg-sun-300',
};

/**
 * One number with its label, drawn as a paper sticker. Use it inside a <dl>: the label is the <dt>
 * and the number is the <dd>, so screen readers read them as a pair.
 */
// label: the text above the number. value: the number. hint: an optional small text under it.
// "icon: Icon" renames the prop, so JSX can use it as a component. tone defaults to "neutral".
export default function StatTile({ label, value, hint, icon: Icon, tone = 'neutral', className }) {
  // A small cartoon card (paper, ink outline, ink base). cn() adds the parent's classes at the end.
  return (
    <div className={cn('card flex items-start gap-3 p-3 sm:p-4', className)}>
      {/* The icon badge, only when an icon was passed. TONES[tone] picks its colour. */}
      {Icon && (
        <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl border-2 border-ink text-ink', TONES[tone])}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
      )}
      {/* The text part. min-w-0 lets long labels wrap inside the flex row. */}
      <div className="min-w-0">
        {/* The label (dt) and the big number (dd) in the rounded display font. */}
        {/* tabular-nums gives all digits the same width. */}
        <dt className="text-sm font-medium text-slate-600">{label}</dt>
        <dd className="font-display text-2xl leading-tight font-bold text-ink tabular-nums">{value}</dd>
        {/* The optional hint, as a second dd for the same label. */}
        {hint && <dd className="text-xs text-slate-500">{hint}</dd>}
      </div>
    </div>
  );
}
