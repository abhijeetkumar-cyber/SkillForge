// useState lets this component remember a value between renders.
import { useState } from 'react';
// cn joins CSS class names and lets later Tailwind classes win over earlier ones.
import { cn } from '@/lib/cn';

// Width, height and font size for each avatar size name.
const SIZES = {
  // 24px circle with very small text.
  xs: 'size-6 text-[0.625rem]',
  // 32px circle.
  sm: 'size-8 text-xs',
  // 40px circle. This is the default size.
  md: 'size-10 text-sm',
  // 48px circle.
  lg: 'size-12 text-base',
  // 64px circle.
  xl: 'size-16 text-lg',
};

/** "Asha Verma" -> "AV", "Ravi" -> "R", "" -> "?" */
function getInitials(name) {
  // Remove outer spaces, split on any run of spaces, and drop empty pieces.
  const parts = name.trim().split(/\s+/).filter(Boolean);
  // No words at all: show a question mark.
  if (parts.length === 0) return '?';
  // The first letter of the first word.
  const first = parts[0][0];
  // The first letter of the last word, but only when there are two or more words.
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  // Join the two letters and make them capitals.
  return (first + last).toUpperCase();
}

/**
 * A round user picture. Shows initials when there is no picture or it fails to load.
 * Set decorative when the name is already shown as text next to the avatar.
 *
 * Props:
 *   src:        the picture URL (optional).
 *   name:       the person's name, used for the initials and the screen reader label.
 *   size:       one of the keys in SIZES. Default "md".
 *   decorative: true hides the avatar from screen readers, so the name is not read twice.
 *   className:  extra classes from the parent.
 */
export default function Avatar({ src, name = '', size = 'md', decorative = false, className }) {
  // Remember WHICH src failed, so a new src gets a new try.
  // failedSrc starts as null, meaning "nothing has failed yet".
  const [failedSrc, setFailedSrc] = useState(null);
  // Show the picture only when we have a URL and that exact URL has not failed before.
  const showImage = Boolean(src) && failedSrc !== src;

  // The round frame.
  // When it is not decorative, role="img" plus aria-label make screen readers
  // treat the whole circle as one picture called by the person's name.
  // When it is decorative, aria-hidden hides it from screen readers completely.
  // "|| undefined" removes the attribute instead of writing aria-hidden="false".
  // The classes make a centred circle that clips its picture, with a light brand
  // background and bold text that the user cannot select by dragging.
  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : name || 'User'}
      aria-hidden={decorative || undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-ink bg-sky-200 font-display font-semibold text-ink select-none',
        SIZES[size],
        className,
      )}
    >
      {/* Choose between the picture and the initials. */}
      {showImage ? (
        // The picture. alt="" because the frame above already has the label.
        // size-full and object-cover fill the circle without stretching the picture.
        // loading="lazy" waits to download until the picture is near the screen.
        // decoding="async" lets the browser decode it without blocking the page.
        // onError runs if the download fails: we remember this src, which re-renders with initials.
        <img
          src={src}
          alt=""
          className="size-full object-cover"
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        // The initials. Hidden from screen readers, which read the frame label instead.
        <span aria-hidden="true">{getInitials(name)}</span>
      )}
    </span>
  );
}
