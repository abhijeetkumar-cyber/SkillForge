// useSyncExternalStore reads a browser setting and re-renders when it changes.
import { useSyncExternalStore } from 'react';

// True on a device whose main pointer is a mouse or a trackpad (it can hover and point exactly).
// Phones and tablets answer false, so they never get a custom cursor.
const QUERY = '(hover: hover) and (pointer: fine)';

// Listen for changes (a tablet that gets a mouse, or loses it).
function subscribe(callback) {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

// The value now.
function getSnapshot() {
  return window.matchMedia(QUERY).matches;
}

// Server rendering (not used yet): assume a touch device, so no custom cursor.
function getServerSnapshot() {
  return false;
}

/** true when the main pointer is a mouse or a trackpad (a desktop or a laptop). */
export default function useFinePointer() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
