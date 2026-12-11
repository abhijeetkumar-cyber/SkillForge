// CatmullRomCurve3 makes a smooth curve through points; Vector3 is a 3D point.
import { CatmullRomCurve3, Vector3 } from 'three';
// The path points and the places.
import { CAMEOS, CHAPTERS, PATH_POINTS, PEEK_POINT, revealTime } from '@/components/forest/forestStory';

/**
 * The snake's path through the forest as a three.js curve, plus the distances along it that the
 * story needs (where the snake peeks out, where it stops at each place, where the path ends).
 * The curve is made once and shared, because the scene and the scroll timeline both need it.
 */

// Made on first use.
let cache = null;

/** The distance along the curve of the curve point nearest to [x, z]. */
function distanceNear(samples, [x, z]) {
  let best = 0;
  let bestGap = Infinity;
  samples.forEach((sample) => {
    const gap = (sample.point.x - x) ** 2 + (sample.point.z - z) ** 2;
    if (gap < bestGap) {
      bestGap = gap;
      best = sample.distance;
    }
  });
  return best;
}

/**
 * The path and its distances:
 *   curve:    the CatmullRomCurve3 on the ground (y = 0)
 *   length:   the full length in world units
 *   samples:  about 1 point per world unit, each { point, distance }, for placing trees away from the path
 *   peek:     the distance where the snake waits after the intro
 *   stops:    the distance of each place's stop, in CHAPTERS order
 */
export function getForestPath() {
  if (cache) return cache;
  // "centripetal" keeps the curve from making loops between close points.
  const curve = new CatmullRomCurve3(
    PATH_POINTS.map(([x, z]) => new Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  const length = curve.getLength();
  // One sample per world unit along the path.
  const count = Math.ceil(length);
  const samples = Array.from({ length: count + 1 }, (_, index) => {
    const distance = (index / count) * length;
    return { point: curve.getPointAt(index / count), distance };
  });
  cache = {
    curve,
    length,
    samples,
    peek: distanceNear(samples, PEEK_POINT),
    stops: CHAPTERS.map((chapter) => distanceNear(samples, chapter.stop)),
  };
  return cache;
}

/** The smallest squared distance from [x, z] to the path (for keeping the path clear of trees). */
export function gapToPathSquared(x, z) {
  const { samples } = getForestPath();
  let best = Infinity;
  for (const { point } of samples) {
    const gap = (point.x - x) ** 2 + (point.z - z) ** 2;
    if (gap < best) best = gap;
  }
  return best;
}

// The story time (units) the camera leaves a place, and the time it arrives at the next one.
// The timeline uses the same numbers (forestTimeline.js), so the cameos happen where they are planned.
export const LEAVE_AFTER = 38;
export const ARRIVE_BEFORE = 48;
// Where a cameo between two places happens: this part of the way through the glide (0 leave, 1 arrive).
const CAMEO_AT = 0.5;

/**
 * Where the camera's travel point is at a share of the way between two stops. The travel tween
 * uses the "sine.inOut" ease, so the share of the distance is (1 - cos(pi * share)) / 2.
 */
function travelAt(from, to, share) {
  return from + (to - from) * ((1 - Math.cos(Math.PI * share)) / 2);
}

let cameoCache = null;

/**
 * The plan of each serpent cameo (CAMEOS in forestStory.js), worked out once:
 *   distance:  where on the path it happens (the curve distance of its middle point)
 *   start/end: the story times it plays between (null for the hero cameo, which the opening plays)
 *   points:    the short curve the serpent moves on, as [x, z] pairs; it starts and ends in cover
 *   covers:    the [x, z] spots of the foliage clumps that hide the serpent before and after
 *   reach:     how far along its curve the head goes (a peek goes out a little and back)
 */
export function getCameoPlan() {
  if (cameoCache) return cameoCache;
  const { curve, length, stops, peek } = getForestPath();
  const point = new Vector3();
  const tangent = new Vector3();
  cameoCache = CAMEOS.map((cameo) => {
    let distance;
    let start = null;
    let end = null;
    if (cameo.at === 'start') {
      distance = peek + cameo.ahead;
    } else {
      // The camera leaves place "from" and arrives at place "to"; the cameo plays in the middle of that leg.
      const leave = revealTime(cameo.from) + LEAVE_AFTER;
      const arrive = revealTime(cameo.to) - ARRIVE_BEFORE;
      // The middle of the glide: the panel of the last place has closed and the next one has not opened yet.
      const middle = leave + (arrive - leave) * CAMEO_AT;
      distance = travelAt(stops[cameo.from], stops[cameo.to], CAMEO_AT) + cameo.ahead;
      start = middle - 14;
      end = middle + 16;
    }
    curve.getPointAt(Math.min(1, distance / length), point);
    curve.getTangentAt(Math.min(1, distance / length), tangent);
    // "right" and "forward" as the camera looks along the path.
    const rightX = -tangent.z;
    const rightZ = tangent.x;
    const at = (across, forward) => [point.x + rightX * across * cameo.side + tangent.x * forward, point.z + rightZ * across * cameo.side + tangent.z * forward];
    const points =
      cameo.kind === 'cross'
        ? [at(6.5, 0), at(3, 0.2), at(1, 0.6), at(-1, 1), at(-3, 1.3), at(-6.5, 1.6)]
        : [at(6, 0), at(3, 0.2), at(1.7, 0.9), at(1.4, 2)];
    const covers = cameo.kind === 'cross' ? [at(3, 0.2), at(-3, 1.3)] : [at(3, 0.2)];
    // A peek brings the head about 1.6 units out of its cover; a cross goes all the way.
    const reach = cameo.kind === 'cross' ? null : 4.9;
    return { ...cameo, distance, start, end, points, covers, reach };
  });
  return cameoCache;
}
