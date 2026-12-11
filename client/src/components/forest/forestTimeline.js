// GSAP builds the scroll timeline that moves the camera, the lights and the serpent cameos.
import gsap from 'gsap';
// The forest path distances and the cameo plan (three.js: this file loads with the 3D code, not with the page).
import { ARRIVE_BEFORE, LEAVE_AFTER, getCameoPlan, getForestPath } from '@/components/forest/forestPath';
// The places and the story times.
import { CHAPTERS, STORY_LENGTH, revealTime } from '@/components/forest/forestStory';

/** Put the camera's travel point at the start of the path if nothing has placed it yet. */
export function placeTravel(state) {
  state.travel ??= getForestPath().peek;
}

/**
 * The story timeline. Its length is STORY_LENGTH units (one unit is 1% of the screen height of
 * scroll), so ScrollTrigger can play it with the scroll: scroll position = timeline time.
 * The camera travels along the path by itself (it no longer follows the serpent). For each place:
 *   1. the camera glides to the stop, and the air takes the colour of the place (DynamicLighting);
 *   2. the forest gets a little brighter, fine dust rises, the light turns on and spreads;
 *   3. the camera turns to show the place (reveal) while the panel is pinned on the other side;
 *   4. the camera turns back to the path and glides on.
 * The serpent shows only in its short cameos (CAMEOS in forestStory.js), between places.
 * Labels at each place let the scroll settle on them.
 */
export function buildStoryTimeline(state) {
  const { stops, length: pathLength } = getForestPath();
  placeTravel(state);
  const timeline = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
  // An empty step at the end gives the timeline its exact length.
  timeline.set({}, {}, STORY_LENGTH);
  timeline.addLabel('intro', 0);

  // The hero cameo: as soon as the visitor scrolls, the serpent goes back into the foliage.
  timeline.to(state.cameos[0], { progress: 1, duration: 34, ease: 'power1.inOut' }, 6);

  // The travel to the first place starts soon after the first scroll and is slow while the
  // introduction, the capabilities and the journey sections are read.
  let leave = 12;
  CHAPTERS.forEach((chapter, index) => {
    const reveal = revealTime(index);
    const place = state.places[index];
    const arrive = reveal - ARRIVE_BEFORE;

    // Back to the path view as the camera leaves the place before.
    timeline.to(state, { reveal: 0, duration: 18, ease: 'power2.inOut' }, leave - 4);
    timeline.to(state, { travel: stops[index], duration: arrive - leave, ease: 'sine.inOut' }, leave);

    // The learning paths place: the path ahead lights up, as a path does for a learner.
    if (chapter.kind === 'path') timeline.to(state, { pathBoost: 1, duration: 40, ease: 'power2.inOut' }, arrive);

    // The camera will show this place (the air turns to its colour as the reveal grows).
    timeline.set(state, { focus: index }, reveal - 46);
    timeline.to(state, { ambient: (index + 1) / CHAPTERS.length, duration: 24, ease: 'sine.inOut' }, reveal - 46);
    timeline.to(place, { spark: 1, duration: 18, ease: 'power1.out' }, reveal - 44);
    timeline.to(place, { lit: 1, duration: 30, ease: 'power2.inOut' }, reveal - 40);
    timeline.to(state, { reveal: 1, duration: 34, ease: 'power2.inOut' }, reveal - 36);
    // A label to settle on: the place fully shown.
    timeline.addLabel(chapter.id, reveal);
    // The dust settles, and the light dims a little once the camera has moved on.
    timeline.to(place, { spark: 0.3, duration: 20 }, reveal + 18);
    timeline.to(place, { lit: 0.7, duration: 30 }, reveal + 45);
    leave = reveal + LEAVE_AFTER;
  });

  // The serpent cameos between places: a short glimpse, timed with the camera's glide.
  getCameoPlan().forEach((cameo, index) => {
    if (cameo.start === null) return;
    const cameoState = state.cameos[index];
    const span = cameo.end - cameo.start;
    if (cameo.kind === 'cross') {
      // Out of one clump, over the path, into the other clump.
      timeline.to(cameoState, { progress: 1, duration: span, ease: 'sine.inOut' }, cameo.start);
    } else {
      // Out a little, a short pause, back into the clump.
      timeline.to(cameoState, { progress: 0.5, duration: span * 0.4, ease: 'sine.out' }, cameo.start);
      timeline.to(cameoState, { progress: 1, duration: span * 0.4, ease: 'sine.in' }, cameo.start + span * 0.6);
    }
  });

  // The finale: the camera goes to the end of the path, every light turns on, and it rises over
  // the lit forest. Times count back from the end of the story.
  const end = STORY_LENGTH;
  timeline.to(state, { reveal: 0, duration: 18, ease: 'power2.inOut' }, leave - 4);
  timeline.to(state, { travel: pathLength - 1, duration: end - 50 - leave, ease: 'sine.inOut' }, leave);
  timeline.to(state, { finale: 1, duration: 90, ease: 'power2.inOut' }, end - 100);
  timeline.to(state, { ambient: 1.35, duration: 80, ease: 'sine.inOut' }, end - 90);
  state.places.forEach((place) => {
    timeline.to(place, { lit: 1, spark: 0.6, duration: 40, ease: 'power2.inOut' }, end - 70);
  });
  timeline.addLabel('finale', STORY_LENGTH);
  return timeline;
}
