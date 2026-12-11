// A seeded random number maker: the forest grows the same way on every visit.
import { seededRandom } from '@/components/world/toon';
// The path, to keep trees off it and out of the camera's view.
import { gapToPathSquared, getForestPath } from '@/components/forest/forestPath';
// The places, the big tree and the bridge.
import { BRIDGE_POINT, CHAPTERS, HERO_TREE } from '@/components/forest/forestStory';
// The forest colours.
import { FOREST_COLORS } from '@/components/forest/forestMaterials';

/**
 * Where every tree, bush, rock, mushroom, flower and grass tuft of the forest stands.
 * Made once per quality level from a fixed seed, so the forest looks the same on every visit.
 * Each list item is { position, rotation, scale, color } for an instanced mesh.
 */

/** The stream: its z at each x (it crosses the path under the bridge). */
export function streamZ(x) {
  return BRIDGE_POINT[1] + Math.sin(x * 0.15) * 1.5;
}

/** The left end of the stream: the foot of the waterfall. */
export const STREAM_START_X = -25;

/** How many of each thing to grow: "low" for phones and slow devices. */
const COUNTS = {
  high: { pines: 190, round: 90, far: 150, bushes: 160, rocks: 80, mushrooms: 16, flowers: 180, grass: 900, patches: 90 },
  low: { pines: 110, round: 50, far: 70, bushes: 90, rocks: 45, mushrooms: 10, flowers: 90, grass: 380, patches: 50 },
};

/** The squared distance from point p to the segment from a to b (all [x, z]). */
function gapToSegmentSquared([px, pz], [ax, az], [bx, bz]) {
  const dx = bx - ax;
  const dz = bz - az;
  const share = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return (px - ax - share * dx) ** 2 + (pz - az - share * dz) ** 2;
}

// Made on first use: the lines of sight of the camera, which must stay clear of trees and bushes.
let sightLines = null;

/**
 * The camera's lines of sight on the ground: from each follow-camera spot to the snake's head
 * (wide and phone camera distances, see CameraController), and from each place's reveal camera to
 * the place. Each item is [from, to, clearance].
 */
function getSightLines() {
  if (sightLines) return sightLines;
  const { curve, length } = getForestPath();
  sightLines = [];
  for (let distance = 0; distance <= length; distance += 2) {
    const point = curve.getPointAt(distance / length);
    const tangent = curve.getTangentAt(distance / length);
    [1, 1.35].forEach((back) => {
      const camera = [point.x + (2.2 - tangent.x * 2.5) * back, point.z + 7.2 * back];
      sightLines.push([camera, [point.x, point.z], 1.8]);
    });
  }
  CHAPTERS.forEach(({ center, stop }) => {
    const awayX = stop[0] - center[0];
    const awayZ = stop[1] - center[1];
    const size = Math.hypot(awayX, awayZ) || 1;
    [1, 1.35].forEach((back) => {
      const camera = [stop[0] + (awayX / size) * 6.5, stop[1] + (awayZ / size) * 6.5 + 7.5 * back];
      sightLines.push([camera, center, 3.4]);
    });
  });
  return sightLines;
}

/**
 * true when [x, z] is free: away from the path, the places, the big tree, the stream and the camera's view.
 * sightGap: extra room from the camera's lines of sight (wide trees need more, so no branch fills the picture).
 */
function isFree(x, z, pathGap, sightGap = 0) {
  if (gapToPathSquared(x, z) < pathGap * pathGap) return false;
  for (const [from, to, clearance] of getSightLines()) {
    if (gapToSegmentSquared([x, z], from, to) < (clearance + sightGap) ** 2) return false;
  }
  for (const chapter of CHAPTERS) {
    const [cx, cz] = chapter.center;
    if ((x - cx) ** 2 + (z - cz) ** 2 < 6.2 ** 2) return false;
  }
  if ((x - HERO_TREE[0]) ** 2 + (z - HERO_TREE[1]) ** 2 < 2.4 ** 2) return false;
  if (x > STREAM_START_X - 3 && Math.abs(z - streamZ(x)) < 2.2) return false;
  // The cliff of the waterfall.
  if ((x + 29) ** 2 + (z + 47.5) ** 2 < 6 ** 2) return false;
  return true;
}

/** Pick a colour from a list with the random maker. */
function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

/** Find a free spot in the box, or null after a few tries. */
function spot(random, box, pathGap, sightGap = 0) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const x = box.minX + random() * (box.maxX - box.minX);
    const z = box.minZ + random() * (box.maxZ - box.minZ);
    if (isFree(x, z, pathGap, sightGap)) return [x, z];
  }
  return null;
}

// The forest area along the path, and the wide area of far trees around it.
const NEAR = { minX: -32, maxX: 32, minZ: -120, maxZ: 18 };

// Made once per quality.
const cache = {};

/** The full layout for a quality level ("high" or "low"). */
export function getForestLayout(quality) {
  if (cache[quality]) return cache[quality];
  const counts = COUNTS[quality] ?? COUNTS.high;
  const random = seededRandom(2027);
  const layout = {
    pines: [],
    round: [],
    bushes: [],
    rocks: [],
    mushrooms: [],
    flowers: [],
    grass: [],
    patches: [],
  };

  // Pines: three cone tiers on a trunk. "size" scales the whole tree.
  for (let index = 0; index < counts.pines; index += 1) {
    const place = spot(random, NEAR, 3.4, 1.6);
    if (!place) continue;
    layout.pines.push({ x: place[0], z: place[1], size: 1.1 + random() * 1.3, turn: random() * Math.PI, color: pick(random, [FOREST_COLORS.pine, FOREST_COLORS.pineDark, FOREST_COLORS.leafTeal]) });
  }
  // Far pines, in a wide band outside the near forest: they give the forest depth.
  for (let index = 0; index < counts.far; index += 1) {
    const side = random() < 0.5 ? -1 : 1;
    const x = side * (32 + random() * 30);
    const z = -150 + random() * 175;
    layout.pines.push({ x, z, size: 1.6 + random() * 1.6, turn: random() * Math.PI, color: pick(random, [FOREST_COLORS.pineDark, FOREST_COLORS.pine]) });
  }
  // Round trees: a trunk and a big leafy ball.
  for (let index = 0; index < counts.round; index += 1) {
    const place = spot(random, NEAR, 3.8, 1.4);
    if (!place) continue;
    layout.round.push({ x: place[0], z: place[1], size: 0.9 + random() * 0.8, turn: random() * Math.PI, color: pick(random, [FOREST_COLORS.leaf, FOREST_COLORS.leafTeal, FOREST_COLORS.moss]) });
  }
  // Bushes: low leafy balls, often next to the path.
  for (let index = 0; index < counts.bushes; index += 1) {
    const place = spot(random, NEAR, 1.9);
    if (!place) continue;
    const size = 0.5 + random() * 0.8;
    layout.bushes.push({ position: [place[0], size * 0.45, place[1]], rotation: [0, random() * 6, 0], scale: [size * 1.2, size * 0.85, size], color: pick(random, [FOREST_COLORS.leaf, FOREST_COLORS.leafTeal, FOREST_COLORS.moss]) });
  }
  // Rocks: flat dark stones with a little moss green in the grey.
  for (let index = 0; index < counts.rocks; index += 1) {
    const place = spot(random, NEAR, 1.6);
    if (!place) continue;
    const size = 0.3 + random() * 0.8;
    layout.rocks.push({ position: [place[0], size * 0.25, place[1]], rotation: [random(), random() * 6, random()], scale: [size, size * 0.6, size * 0.9], color: pick(random, [FOREST_COLORS.rock, '#2f3632', '#454c45']) });
  }
  // Small pale mushrooms with a faint glow, in groups of 3 to 5 (quiet, never neon).
  for (let group = 0; group < counts.mushrooms; group += 1) {
    const place = spot(random, NEAR, 1.5);
    if (!place) continue;
    const color = pick(random, ['#5e5644', '#4f5a50', '#665c47']);
    const many = 3 + Math.floor(random() * 3);
    for (let index = 0; index < many; index += 1) {
      const size = 0.6 + random() * 0.9;
      const x = place[0] + (random() - 0.5) * 1.2;
      const z = place[1] + (random() - 0.5) * 1.2;
      layout.mushrooms.push({ x, z, size, color });
    }
  }
  // Small wild flowers near the path: ivory, sage and champagne specks.
  for (let index = 0; index < counts.flowers; index += 1) {
    const place = spot(random, { minX: -14, maxX: 14, minZ: -112, maxZ: 12 }, 1.3);
    if (!place) continue;
    layout.flowers.push({ position: [place[0], 0.18, place[1]], scale: [0.09, 0.09, 0.09], color: pick(random, ['#bdb6a2', '#8e978f', '#a89472']) });
  }
  // Grass tufts: thin cones in a band along both sides of the path.
  for (let index = 0; index < counts.grass; index += 1) {
    const place = spot(random, { minX: -16, maxX: 16, minZ: -114, maxZ: 14 }, 1.25);
    if (!place) continue;
    const height = 0.35 + random() * 0.45;
    layout.grass.push({ position: [place[0], height / 2, place[1]], rotation: [(random() - 0.5) * 0.3, random() * 6, (random() - 0.5) * 0.3], scale: [0.09, height, 0.09], color: pick(random, [FOREST_COLORS.moss, FOREST_COLORS.mossLight, FOREST_COLORS.leaf]) });
  }
  // Lighter ground patches, so the forest floor is not one flat colour.
  for (let index = 0; index < counts.patches; index += 1) {
    const x = -34 + random() * 68;
    const z = -122 + random() * 142;
    const size = 2 + random() * 4;
    layout.patches.push({ position: [x, 0.01, z], rotation: [-Math.PI / 2, 0, random() * 6], scale: [size, size * 0.7, 1], color: pick(random, [FOREST_COLORS.groundLight, '#0f1813', '#1f2c22']) });
  }

  cache[quality] = layout;
  return layout;
}
