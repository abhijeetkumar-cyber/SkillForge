// cn joins CSS class names and lets later Tailwind classes win over earlier ones.
import { cn } from '@/lib/cn';

// Background, text and thin inner line colours for each badge style (the landing palette since 4.46).
const VARIANTS = {
  // Grey, for plain labels.
  neutral: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200',
  // Soft sage with deep forest text.
  brand: 'bg-forest-100 text-forest-900',
  // Soft gold, for good and finished states like "Completed" (completed is gold on the learning path).
  success: 'bg-gold-200/60 text-gold-700 ring-1 ring-inset ring-gold-500/30',
  // Amber, for states that need attention like "Due soon".
  warning: 'bg-amber-50 text-amber-900 ring-1 ring-inset ring-amber-200',
  // Red, for bad states like "Rejected".
  danger: 'bg-red-50 text-red-800 ring-1 ring-inset ring-red-200',
  // Soft sage with emerald text, for general information like "Open".
  info: 'bg-forest-100 text-forest-700 ring-1 ring-inset ring-forest-700/15',
};

// The colour of the small dot for each style. It is a stronger shade of the badge colour.
const DOT_COLOURS = {
  neutral: 'bg-slate-400',
  brand: 'bg-forest-700',
  success: 'bg-gold-500',
  warning: 'bg-amber-500',
  danger: 'bg-red-500',
  info: 'bg-forest-700',
};

// Padding and text size for each badge size.
const SIZES = {
  // Small and tight. This is the default.
  sm: 'px-2 py-0.5 text-xs',
  // A bit larger.
  md: 'px-2.5 py-1 text-sm',
};

/**
 * A small status label: "Published", "Beginner", "Pending approval".
 *
 * Props:
 *   variant:   the colour style (a key of VARIANTS). Default "neutral".
 *   size:      "sm" or "md". Default "sm".
 *   dot:       true shows a small coloured dot before the text.
 *   icon:      an optional icon component shown before the text.
 *   className: extra classes from the parent.
 *   children:  the label text.
 *   ...props:  any other props (like title or id) are passed on to the <span>.
 */
export default function Badge({ variant = 'neutral', size = 'sm', dot = false, icon: Icon, className, children, ...props }) {
  // A pill shape: items in a row with a small gap, fully rounded corners,
  // medium weight text that never wraps; the thin inner line comes from the variant.
  // The colour and size classes come from the lookup objects above.
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-sans font-medium whitespace-nowrap',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    >
      {/* The optional dot: a 6px circle. aria-hidden hides it from screen readers, it is only decoration. */}
      {dot && <span className={cn('size-1.5 rounded-full', DOT_COLOURS[variant])} aria-hidden="true" />}
      {/* The optional icon, also hidden from screen readers. */}
      {Icon && <Icon className="size-3.5" aria-hidden="true" />}
      {/* The label text. */}
      {children}
    </span>
  );
}
