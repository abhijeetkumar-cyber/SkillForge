// motion.circle animates how much of the circle is drawn.
import { motion } from 'motion/react';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

/**
 * A round progress meter: a track circle and a coloured arc for the percent.
 * percent: 0 to 100. The text in the middle shows the percent.
 */
export default function ProgressRing({ percent, className }) {
  // pathLength runs from 0 (nothing drawn) to 1 (full circle).
  const fraction = Math.min(1, Math.max(0, percent / 100));
  return (
    // role="img" with a label: screen readers read one sentence, not the drawing.
    <div className={cn('relative size-28 shrink-0', className)} role="img" aria-label={`Course progress ${percent}%`}>
      {/* Turn the drawing so the arc starts at the top. */}
      <svg viewBox="0 0 100 100" className="size-full -rotate-90">
        {/* The full track. */}
        <circle cx="50" cy="50" r="42" fill="none" strokeWidth="10" className="stroke-ink/10" />
        {/* The arc. Motion moves pathLength to the new value with a spring-like ease. */}
        <motion.circle
          cx="50"
          cy="50"
          r="42"
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          className="stroke-grass-500"
          initial={false}
          animate={{ pathLength: fraction }}
          transition={{ duration: 0.8, ease: [0.23, 1, 0.32, 1] }}
        />
      </svg>
      {/* The percent in the middle. tabular-nums keeps the digits the same width. */}
      <span className="absolute inset-0 grid place-items-center font-display text-2xl font-bold text-ink tabular-nums" aria-hidden="true">
        {percent}%
      </span>
    </div>
  );
}
