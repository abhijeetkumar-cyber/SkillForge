// useRef holds the <span> and the number it shows now.
import { useRef } from 'react';
// GSAP counts the number up; useGSAP cleans the tween up on unmount.
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

// Show numbers with Indian digit grouping, for example 1,200.
const formatNumber = (number) => Math.round(number).toLocaleString('en-IN');

/**
 * A number that counts up to its new value, like a game score.
 * value:        the number to show.
 * delay:        seconds to wait before counting (to land with the snake's bite).
 * reduceMotion: true shows the new number at once.
 */
export default function AnimatedNumber({ value, delay = 0, reduceMotion, className }) {
  // The <span>. GSAP writes the text into it.
  const spanRef = useRef(null);
  // The number the span shows now. null before the first draw.
  const shownRef = useRef(null);

  // Runs before the browser paints, on the first render and each time value changes.
  useGSAP(
    () => {
      // The span. Stop if it is not in the page.
      const span = spanRef.current;
      if (!span) return;
      // The number we count from, then remember the new one.
      const from = shownRef.current;
      shownRef.current = value;
      // First draw, no change, or less motion: write the number at once.
      if (from === null || from === value || reduceMotion) {
        span.textContent = formatNumber(value);
        return;
      }
      // Count from the old number to the new one, fast at first and slow at the end.
      const counter = { value: from };
      gsap.to(counter, {
        value,
        duration: 0.9,
        delay,
        ease: 'power2.out',
        onUpdate: () => {
          span.textContent = formatNumber(counter.value);
        },
      });
    },
    { dependencies: [value, reduceMotion] },
  );

  // The span has no React children: GSAP owns its text, so React never overwrites it.
  // tabular-nums gives each digit the same width, so the number does not wobble while it counts.
  return <span ref={spanRef} className={cn('tabular-nums', className)} />;
}
