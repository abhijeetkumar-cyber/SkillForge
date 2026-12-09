// useSyncExternalStore reads a value that lives outside React (here: a browser setting)
// and re-renders the component when that value changes.
import { useSyncExternalStore } from 'react';

// The media query that is true when the user asked the system for less motion.
const QUERY = '(prefers-reduced-motion: reduce)';

// Tell React how to listen for changes. React calls this with a callback,
// and calls the returned function to stop listening.
function subscribe(callback) {
  // The live media query object of the browser.
  const media = window.matchMedia(QUERY);
  // Call React's callback each time the setting changes.
  media.addEventListener('change', callback);
  // Stop listening when no component needs the value.
  return () => media.removeEventListener('change', callback);
}

// The current value on the client: true when less motion is asked for.
function getSnapshot() {
  return window.matchMedia(QUERY).matches;
}

// The value for server rendering (not used by this app yet). Assume full motion.
function getServerSnapshot() {
  return false;
}

/** true when the user turned on "reduce motion" in the system settings. */
export default function usePrefersReducedMotion() {
  // React keeps the value in step with the browser setting.
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
