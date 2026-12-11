/**
 * Jumps between the sections of the landing page. The navbar sits outside the forest journey, so
 * it cannot call the journey's jump directly. It sends a window event instead. In the 3D story the
 * journey answers the event and jumps with its fade, which hides a fast replay of the story. On
 * the plain page nobody answers, so the page scrolls to the section here. Either way the section
 * heading gets the focus for keyboard and screen reader users.
 */

// The name of the window event. ForestJourney listens to it.
export const LANDING_JUMP_EVENT = 'skillforge:landing-jump';

// The navbar height (pixels) plus a little room, so a heading never hides under the bar.
export const NAV_ROOM = 88;

/** Put the focus on the section's heading (an element with the id "<id>-title", if there is one). */
export function focusSection(id) {
  document.getElementById(`${id}-title`)?.focus({ preventScroll: true });
}

/** Go to the section with this id: through the journey if it answers, else with a plain scroll. */
export function jumpToSection(id) {
  // cancelable: the journey calls preventDefault() when it takes the jump.
  const event = new CustomEvent(LANDING_JUMP_EVENT, { detail: { id }, cancelable: true });
  // dispatchEvent returns false when a listener called preventDefault().
  const unanswered = window.dispatchEvent(event);
  if (!unanswered) return;
  const element = document.getElementById(id);
  if (!element) return;
  // The section's top, under the navbar.
  const top = element.getBoundingClientRect().top + window.scrollY - NAV_ROOM;
  window.scrollTo({ top });
  focusSection(id);
}
