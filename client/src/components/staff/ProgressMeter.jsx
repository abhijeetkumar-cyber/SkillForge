// cn joins class names.
import { cn } from '@/lib/cn';

/**
 * A plain progress bar with its percent. label names it for screen readers. No animation.
 * The bar is champagne gold (a small accent of the workspace); the percent next to it gives the value in text.
 */
export default function ProgressMeter({ percent, label, className }) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} className="h-1.5 w-full min-w-16 overflow-hidden rounded-full bg-zinc-200">
        <div className="h-full rounded-full bg-gold-500" style={{ width: `${value}%` }} />
      </div>
      <span className="w-9 shrink-0 text-right text-xs text-zinc-600 tabular-nums">{value}%</span>
    </div>
  );
}
