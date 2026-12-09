// cn joins CSS class names and lets later Tailwind classes win over earlier ones.
import { cn } from '@/lib/cn';

// Background, text and thin outline colours for each badge style.
// "ring-slate-500/20" means the outline colour at 20% opacity.
const VARIANTS = {
  // Grey, for plain labels.
  neutral: 'bg-slate-100 text-slate-700',
  // The app's brand colour.
  brand: 'bg-brand-100 text-brand-800',
  // Green, for good states like "Published".
  success: 'bg-grass-100 text-emerald-800',
  // Yellow, for states that need attention like "Pending".
  warning: 'bg-sun-200 text-amber-900',
  // Red, for bad states like "Rejected".
  danger: 'bg-red-100 text-red-800',
  // Blue, for general information.
  info: 'bg-sky-100 text-sky-800',
};

// The colour of the small dot for each style. It is a stronger shade of the badge colour.
const DOT_COLOURS = {
  neutral: 'bg-slate-400',
  brand: 'bg-brand-500',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-red-500',
  info: 'bg-sky-500',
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
  // medium weight text that never wraps, and a thin outline drawn inside the edge.
  // The colour and size classes come from the lookup objects above.
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-ink/70 font-display font-semibold whitespace-nowrap',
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
