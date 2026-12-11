// cn joins class names and drops empty ones.
import { cn } from '@/lib/cn';

/** The colour variants of a staff button. Each one is an @utility in src/index.css. */
export const STAFF_BUTTON_VARIANTS = {
  primary: 'sbtn-primary',
  secondary: 'sbtn-secondary',
  ghost: 'sbtn-ghost',
  danger: 'sbtn-danger',
  dangerSolid: 'sbtn-danger-solid',
};

/** The sizes. "md" is the size of the sbtn utility. */
export const STAFF_BUTTON_SIZES = {
  sm: 'px-2.5 py-1.5 text-xs',
  md: '',
  icon: 'size-8 p-0',
};

/**
 * The class list of a staff button. Use it on a <Link> that must look like a button:
 *   <Link to="/workspace/courses/new" className={staffButtonClasses()}>Create course</Link>
 */
export function staffButtonClasses({ variant = 'primary', size = 'md', fullWidth = false, className } = {}) {
  return cn('sbtn', STAFF_BUTTON_VARIANTS[variant], STAFF_BUTTON_SIZES[size], fullWidth && 'w-full', className);
}
