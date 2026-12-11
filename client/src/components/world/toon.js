// DataTexture holds a tiny image made in code; NearestFilter keeps its steps hard (no smoothing).
import { DataTexture, NearestFilter, RedFormat } from 'three';

// The gradient is made once and shared by every cartoon material.
let gradient = null;

/**
 * The light steps of the cartoon look. MeshToonMaterial reads this tiny 4-pixel image to
 * turn smooth shading into 4 flat bands (shadow, mid, light, highlight), like a cartoon.
 *   <meshToonMaterial color="#6cc24a" gradientMap={getToonGradient()} />
 */
export function getToonGradient() {
  if (gradient) return gradient;
  // Four brightness steps, from the shadow side to the lit side.
  const steps = new Uint8Array([95, 150, 210, 255]);
  gradient = new DataTexture(steps, steps.length, 1, RedFormat);
  // Hard steps: read the nearest pixel, never blend two.
  gradient.minFilter = NearestFilter;
  gradient.magFilter = NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;
  return gradient;
}

/**
 * The colours of the 3D world: the landing page palette (since 4.47). An enchanted forest island at the
 * golden hour: deep forest and emerald plants, warm earth, ivory walls, champagne gold roofs and light.
 * Only the colours changed; the islands, the snake and every movement are the original ones.
 */
export const WORLD_COLORS = {
  // The outline colour of the snake: dark forest green.
  ink: '#102c25',
  // The sky: rich forest green above, a light champagne haze at the horizon (the golden hour).
  skyTop: '#2a5e4a',
  skyHorizon: '#eadfbd',
  // The grass top of each island: emerald, and a deeper rim.
  grass: '#3f7d55',
  grassDark: '#286b50',
  // The earth under the grass.
  dirt: '#6b5236',
  dirtDark: '#4a3826',
  rock: '#7d8a80',
  sand: '#e5d4a8',
  sandDark: '#c6a15b',
  wood: '#a07a3a',
  woodDark: '#5a4420',
  // Leaves: deep green crowns with lighter sage tips.
  leaf: '#2f6b4a',
  leafLight: '#6fa47a',
  pine: '#1f5a43',
  trunk: '#4a3826',
  // Buildings: champagne gold roofs on warm ivory walls.
  roof: '#c6a15b',
  wall: '#f7f5ec',
  water: '#4f9a8a',
  waterDeep: '#2f6f66',
  // Clouds in warm ivory (the gold sunlight tints them).
  cloud: '#f7f5ec',
  sun: '#e5c27a',
  // Flowers: soft gold, champagne, ivory, sage and a warm amber.
  flowers: ['#e5d4a8', '#c6a15b', '#f7f5ec', '#dce8dd', '#e8b86b'],
};

/** A small seeded random number maker, so the scenery looks the same on every visit. */
export function seededRandom(seed) {
  let value = seed % 2147483647;
  if (value <= 0) value += 2147483646;
  // Returns a number from 0 to 1 each call.
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}
