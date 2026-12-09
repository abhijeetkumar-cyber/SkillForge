// useEffect watches the element after render; useState remembers its width.
import { useEffect, useState } from 'react';

/**
 * The width of an element in CSS pixels, kept up to date when it changes size.
 * Returns 0 until the first measurement.
 *
 *   const boxRef = useRef(null);
 *   const width = useElementWidth(boxRef);
 */
export default function useElementWidth(ref) {
  // The last measured width.
  const [width, setWidth] = useState(0);

  useEffect(() => {
    // The element. Stop if it is not in the page yet.
    const element = ref.current;
    if (!element) return undefined;
    // ResizeObserver calls us each time the element's size changes (and once at the start).
    const observer = new ResizeObserver(([entry]) => {
      // Round, so tiny sub-pixel changes do not re-render.
      setWidth(Math.round(entry.contentRect.width));
    });
    // Start watching.
    observer.observe(element);
    // Stop watching when the component leaves the page.
    return () => observer.disconnect();
  }, [ref]);

  return width;
}
