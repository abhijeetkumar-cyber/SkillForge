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

/** The colours of the 3D world (the same values as the world palette in index.css). */
export const WORLD_COLORS = {
  ink: '#261e48',
  skyTop: '#6fc3ff',
  skyHorizon: '#e3f5ff',
  grass: '#78cc52',
  grassDark: '#4fa83e',
  dirt: '#b97a46',
  dirtDark: '#8a5730',
  rock: '#a79fb8',
  sand: '#f2d89c',
  sandDark: '#e2b866',
  wood: '#c07a3f',
  woodDark: '#8a4f24',
  leaf: '#4fb548',
  leafLight: '#8fdc5a',
  pine: '#2f9a5b',
  trunk: '#8a5730',
  roof: '#ef4f6c',
  wall: '#fff3dc',
  water: '#5cc4f0',
  waterDeep: '#3a9ad6',
  cloud: '#ffffff',
  sun: '#ffb84d',
  flowers: ['#ff7aa2', '#ffd24d', '#ffffff', '#b48cff', '#ff8a3d'],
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
