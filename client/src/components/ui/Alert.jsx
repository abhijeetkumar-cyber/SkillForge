// Import four icon components from the lucide-react icon library.
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
// Import cn, our helper that joins CSS class names and fixes Tailwind conflicts.
import { cn } from '@/lib/cn';

// One entry per alert style. Each entry holds the box colours, the icon colour
// and which icon to show. Keeping them in one object makes it easy to add a style.
const VARIANTS = {
  // Soft sage box with an "i" icon, for neutral information.
  info: { classes: 'border-forest-700/15 bg-forest-100/70 text-forest-950', iconClasses: 'text-forest-700', icon: Info },
  // Soft gold box with a check mark, for good news.
  success: { classes: 'border-gold-500/30 bg-gold-200/40 text-forest-950', iconClasses: 'text-gold-700', icon: CircleCheck },
  // Amber box with a triangle, for "be careful" messages.
  warning: { classes: 'border-amber-200 bg-amber-50 text-amber-950', iconClasses: 'text-amber-600', icon: TriangleAlert },
  // Red box with a circle "!", for errors.
  error: { classes: 'border-red-200 bg-red-50 text-red-950', iconClasses: 'text-red-600', icon: CircleAlert },
};

/**
 * A message box inside the page: a form error from the server, a notice, a warning.
 * "error" alerts use role="alert", so screen readers announce them at once.
 *
 * Props:
 *   variant:   which style to use ("info", "success", "warning" or "error"). Default "info".
 *   title:     an optional bold first line.
 *   children:  the message text (anything placed between <Alert> and </Alert>).
 *   className: extra classes from the parent, added last so they can override ours.
 */
export default function Alert({ variant = 'info', title, children, className }) {
  // Look up the style for this variant. "icon: Icon" renames the icon to Icon,
  // because React needs a capital first letter to treat it as a component.
  const { classes, iconClasses, icon: Icon } = VARIANTS[variant];

  // The outer box.
  // role="alert" makes screen readers read the message out right away (used for errors).
  // role="status" is a polite version: it is read out when the reader is not busy.
  // The classes lay the icon and text side by side, round the corners and add a border and padding.
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn('flex gap-3 rounded-2xl border p-4 text-sm', classes, className)}
    >
      {/* The icon. It does not get smaller, and mt-px nudges it down 1px to line up with the text. */}
      {/* aria-hidden="true" hides it from screen readers, because it is only decoration. */}
      <Icon className={cn('mt-px size-5 shrink-0', iconClasses)} aria-hidden="true" />
      {/* The text column. min-w-0 lets long words wrap instead of pushing the box wider. */}
      <div className="min-w-0">
        {/* Show the bold title only when one was given. */}
        {title && <p className="font-semibold">{title}</p>}
        {/* Show the message only when there is one. Add a small top gap if a title sits above it. */}
        {children && <div className={cn(title && 'mt-1')}>{children}</div>}
      </div>
    </div>
  );
}
