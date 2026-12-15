// useId makes a unique id, used to link the bar to its label.
import { useId } from 'react';
// cn joins CSS class names and lets later Tailwind classes win over earlier ones.
import { cn } from '@/lib/cn';

// The height of the bar for each size.
const SIZES = {
  // 6px tall.
  sm: 'h-1.5',
  // 8px tall. This is the default.
  md: 'h-2',
  // 12px tall.
  lg: 'h-3',
};

// The fill colour of the bar.
const VARIANTS = {
  // Emerald, the colour of work in progress (the current place). This is the default.
  brand: 'bg-[linear-gradient(90deg,var(--color-brand-600),var(--sf-brand-light))]',
  // Champagne gold, for finished or passed (completed places are gold on the learning path).
  success: 'bg-[linear-gradient(90deg,var(--sf-gold-deep),var(--sf-gold-light))]',
};

// The track and the text on each surface. light: panels. dark: the deep green of the forest.
const TONES = {
  light: { track: 'bg-forest-100', label: 'text-slate-700', value: 'text-slate-500' },
  dark: { track: 'bg-white/15', label: 'text-ivory-50/85', value: 'text-ivory-50/70' },
};

/**
 * A horizontal progress bar: course progress, upload progress, quiz score.
 *
 * Props:
 *   value:     how far along it is.
 *   max:       the value that means "full". Default 100.
 *   label:     optional text above the bar.
 *   showValue: true shows the percent above the bar.
 *   size:      "sm", "md" or "lg".
 *   variant:   "brand" (emerald, in progress) or "success" (gold, completed).
 *   tone:      "light" on a panel (default) or "dark" on the deep green forest.
 *   className: extra classes for the wrapper.
 */
export default function ProgressBar({ value, max = 100, label, showValue = false, size = 'md', variant = 'brand', tone = 'light', className }) {
  // The colours of the surface.
  const look = TONES[tone] ?? TONES.light;
  // A unique id for the label text.
  const labelId = useId();
  // Guard against a max of 0 or less, which would break the division below.
  const safeMax = max > 0 ? max : 100;
  // Turn value into a number (bad values become 0), then keep it between 0 and safeMax.
  const clamped = Math.min(Math.max(Number(value) || 0, 0), safeMax);
  // The fill amount as a whole percent from 0 to 100.
  const percent = Math.round((clamped / safeMax) * 100);

  // The wrapper takes the full width.
  return (
    <div className={cn('w-full', className)}>
      {/* The top row, only when there is a label or a percent to show. */}
      {(label || showValue) && (
        // Label on the left, percent on the right, small gap below.
        <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
          {/* The label. Its id is used by aria-labelledby on the bar. */}
          {label && (
            <span id={labelId} className={cn('font-medium', look.label)}>
              {label}
            </span>
          )}
          {/* The percent text. ml-auto pushes it right even without a label. */}
          {/* tabular-nums gives every digit the same width, so the text does not jiggle as it changes. */}
          {/* aria-hidden hides it, because the bar below already tells screen readers the value. */}
          {showValue && (
            <span className={cn('ml-auto tabular-nums', look.value)} aria-hidden="true">
              {percent}%
            </span>
          )}
        </div>
      )}
      {/* The track: soft sage on a panel, a faint light on the forest. */}
      {/* role="progressbar" tells screen readers this is a progress bar. */}
      {/* aria-labelledby names it with the label text. Without a label, aria-label names it "Progress". */}
      {/* aria-valuemin, aria-valuemax and aria-valuenow give the range and the current value. */}
      {/* aria-valuetext is what is actually read out, such as "40%". */}
      {/* overflow-hidden clips the coloured fill to the rounded track. */}
      <div
        role="progressbar"
        aria-labelledby={label ? labelId : undefined}
        aria-label={label ? undefined : 'Progress'}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={clamped}
        aria-valuetext={`${percent}%`}
        className={cn('w-full overflow-hidden rounded-full', look.track, SIZES[size])}
      >
        {/* The coloured fill. It is always full width; progress-fill (index.css) slides it left */}
        {/* by --progress-offset, so 40% shows as a bar moved 60% to the left. Moving with */}
        {/* transform does no layout work, and the bar fills up from 0 when it first shows. */}
        {/* The offset is set inline, because the percent changes at runtime. */}
        <div
          className={cn('progress-fill h-full rounded-full', VARIANTS[variant])}
          style={{ '--progress-offset': `${percent - 100}%` }}
        />
      </div>
    </div>
  );
}
