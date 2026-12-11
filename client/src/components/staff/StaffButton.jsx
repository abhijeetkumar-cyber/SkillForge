// The spinner icon for a busy button.
import { LoaderCircle } from 'lucide-react';
// The shared class list.
import { staffButtonClasses } from '@/components/staff/staffButtonClasses';

/**
 * A plain button of the staff workspace.
 *   <StaffButton variant="secondary" leftIcon={Eye} onClick={...}>Preview</StaffButton>
 * loading: shows a spinner, sets aria-busy and stops clicks. The label stays, so the width does not jump.
 * type defaults to "button", so a button inside a form never sends the form by accident.
 */
export default function StaffButton({ variant = 'primary', size = 'md', fullWidth = false, leftIcon: LeftIcon, loading = false, disabled, type = 'button', className, children, ref, ...props }) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={staffButtonClasses({ variant, size, fullWidth, className })}
      {...props}
    >
      {/* The spinner while busy, else the icon. motion-safe: a reduced-motion user gets a still icon. */}
      {loading ? <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" /> : LeftIcon && <LeftIcon className="size-4" aria-hidden="true" />}
      {children}
    </button>
  );
}
