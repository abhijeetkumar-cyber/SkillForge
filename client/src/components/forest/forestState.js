// The places, so each one gets its own light numbers, and the serpent cameos.
import { CAMEOS, CHAPTERS } from '@/components/forest/forestStory';

/**
 * The shared numbers of the forest story. GSAP timelines change them; the 3D scene reads them on
 * every frame. They are plain numbers in one object (not React state), so 60 changes a second
 * never re-render React.
 *
 * Opening (time based, CinematicIntro): dawn, fog, fireflies, introCam, peek.
 * Story (scroll based, buildStoryTimeline in forestTimeline.js): the rest.
 * This file has no three.js import, so the page text never waits for the 3D code.
 */
export function createForestState() {
  return {
    // The opening: the forest comes out of the dark, the mist, the floating dust, the camera settles.
    dawn: 0,
    fog: 0,
    fireflies: 0,
    introCam: 0,
    // The hero cameo: 0 hidden in the foliage, 1 out (the serpent peeks at the path).
    peek: 0,

    // The camera's travel point along the path (world units). null: not placed yet.
    travel: null,
    // The path ahead lights up after the learning paths place.
    pathBoost: 0,
    // How lit the whole forest is: 0 dark, 1 every place lit, up to 1.4 in the finale.
    ambient: 0,
    // 0: the camera travels along the path. 1: it shows the place in focus.
    reveal: 0,
    // The place the camera shows (-1: none).
    focus: -1,
    // 0 to 1: the camera rises over the whole lit forest at the end.
    finale: 0,
    // Each place: lit (its light, 0 to 1) and spark (the dust that rises, 0 to 1).
    places: CHAPTERS.map(() => ({ lit: 0, spark: 0 })),
    // Each serpent cameo: 0 hidden, then along its short curve (a peek goes out and back; a cross goes over).
    cameos: CAMEOS.map(() => ({ progress: 0 })),

    // The point the camera looks at (CameraController writes it; the floating dust reads it).
    view: { x: 0, y: 0, z: 0 },
  };
}
