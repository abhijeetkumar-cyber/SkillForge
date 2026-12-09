// cn joins CSS class names and lets later Tailwind classes win over earlier ones.
import { cn } from '@/lib/cn';

/** Colour variants. Each one is an @utility in src/index.css. */
export const BUTTON_VARIANTS = {
  // Solid brand colour with white text. For the main action on a page.
  primary: 'btn-primary',
  // Light brand background. For a second, less important action.
  secondary: 'btn-secondary',
  // White with a grey border.
  outline: 'btn-outline',
  // No background until hover. For quiet actions like icon buttons.
  ghost: 'btn-ghost',
  // Solid red. For actions that delete or cannot be undone.
  danger: 'btn-danger',
  // Chunky orange arcade button with a base under it. For the main action of the snake quest.
  game: 'btn-game',
};

/** Sizes. "md" is the size that the btn utility already has. */
export const BUTTON_SIZES = {
  // Less padding and smaller text.
  sm: 'px-3 py-1.5 text-xs',
  // No extra classes: the btn utility already has the medium size.
  md: '',
  // More padding and bigger text.
  lg: 'px-5 py-3 text-base',
  // A 40px square with no padding, for a button that holds only an icon.
  icon: 'size-10 p-0',
};

/**
 * The class list of a button. Use it on a <Link> that must look like a button:
 *   <Link to="/courses" className={buttonClasses({ variant: 'outline' })}>Courses</Link>
 *
 * It takes one object. Every key has a default, and "= {}" lets you call it with no argument at all.
 */
export function buttonClasses({ variant = 'primary', size = 'md', fullWidth = false, className } = {}) {
  // Join: the base button shape, the colour, the size, full width when asked,
  // and finally the caller's own classes (which win over the others).
  return cn('btn', BUTTON_VARIANTS[variant], BUTTON_SIZES[size], fullWidth && 'w-full', className);
}
