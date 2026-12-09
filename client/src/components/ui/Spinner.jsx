// A circle icon with a gap, which looks like a loader when it spins.
import { LoaderCircle } from 'lucide-react';
// cn joins CSS class names and lets later Tailwind classes win over earlier ones.
import { cn } from '@/lib/cn';

// The width and height of the spinner for each size.
const SIZES = {
  // 16px, for inside buttons.
  sm: 'size-4',
  // 24px. This is the default.
  md: 'size-6',
  // 40px, for a full page loader.
  lg: 'size-10',
};

/**
 * A loading indicator. With a label, screen readers announce it (role="status").
 * Pass label={null} when the text next to it already says what is loading.
 */
export default function Spinner({ size = 'md', label = 'Loading', className }) {
  // The wrapper.
  // role="status" makes screen readers politely announce the label text.
  // Without a label the role is left out, so nothing is announced.
  // The classes centre the icon and colour it with the brand colour.
  return (
    <span
      role={label ? 'status' : undefined}
      className={cn('inline-flex items-center justify-center text-brand-600', className)}
    >
      {/* The spinning icon. animate-spin turns it one full circle per second, forever. */}
      {/* For users who ask for less motion, it spins slower (2s per turn) instead of stopping, */}
      {/* so they can still see that something is loading. */}
      {/* aria-hidden hides the icon itself from screen readers. */}
      <LoaderCircle
        className={cn('animate-spin motion-reduce:animate-[spin_2s_linear_infinite]', SIZES[size])}
        aria-hidden="true"
      />
      {/* The label text. sr-only hides it on screen but screen readers still read it. */}
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}
