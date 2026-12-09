// cn joins CSS class names.
import { cn } from '@/lib/cn';

// The colour of the icon badge for each tone.
const TONES = {
  sun: 'bg-sun-300',
  grass: 'bg-grass-300',
  sky: 'bg-sky-200',
  berry: 'bg-pink-200',
  wood: 'bg-wood-300',
  danger: 'bg-red-200',
};

/**
 * One number of the learner's stats as a paper sticker: an icon badge, a big number and a label.
 * value: the number or short text. label: what it counts. hint: an optional small line.
 */
export default function StatSticker({ icon: Icon, value, label, hint, tone = 'sun', className }) {
  return (
    <div className={cn('card flex items-center gap-3 p-3 sm:p-4', className)}>
      <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl border-2 border-ink text-ink', TONES[tone])} aria-hidden="true">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        {/* The number in the display font; tabular-nums keeps digits the same width. */}
        <p className="font-display text-2xl leading-none font-bold text-ink tabular-nums">{value}</p>
        <p className="mt-1 truncate text-sm font-medium text-slate-600">{label}</p>
        {hint && <p className="truncate text-xs text-slate-500">{hint}</p>}
      </div>
    </div>
  );
}
