// cn joins CSS class names.
import { cn } from '@/lib/cn';

// The colour of the round icon badge for each tone, from the forest and gold palette.
const TONES = {
  gold: 'bg-gold-200 text-forest-900',
  emerald: 'bg-forest-100 text-forest-700',
  sage: 'bg-grass-100 text-forest-900',
  ivory: 'bg-sand-100 text-gold-700',
  danger: 'bg-red-100 text-red-700',
};

/**
 * One number as a quiet tile: a round icon badge, a serif number and a label.
 * value: the number or short text. label: what it counts. hint: an optional small line.
 */
export default function StatSticker({ icon: Icon, value, label, hint, tone = 'gold', className }) {
  return (
    <div className={cn('card flex items-center gap-3 p-3 sm:p-4', className)}>
      {/* The round icon badge in the colour of the tone (gold when the tone is not known). */}
      <span className={cn('grid size-11 shrink-0 place-items-center rounded-full', TONES[tone] ?? TONES.gold)} aria-hidden="true">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        {/* The number in the serif; tabular-nums keeps digits the same width. */}
        <p className="font-serif text-2xl leading-none text-forest-900 tabular-nums">{value}</p>
        <p className="mt-1 truncate text-sm font-medium text-slate-600">{label}</p>
        {hint && <p className="truncate text-xs text-slate-500">{hint}</p>}
      </div>
    </div>
  );
}
