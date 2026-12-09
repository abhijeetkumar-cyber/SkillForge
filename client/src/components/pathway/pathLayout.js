// CatmullRomCurve3: a smooth curve through points. Vector3: a 3D point.
import { CatmullRomCurve3, Vector3 } from 'three';
// The seeded random maker, so a path looks the same on every visit.
import { seededRandom } from '@/components/world/toon';

// Space between checkpoints across a row, and between rows (world units).
const STEP_X = 3.6;
const STEP_Z = 3.4;

/**
 * The winding path for "count" checkpoints, laid like a snake: across a row,
 * a round U-turn, back across the next row, and so on. Row 1 is nearest the camera.
 *
 * Returns:
 *   checkpoints  [Vector3] where each checkpoint stands
 *   curve        the smooth path through them (with a lead-in before the first and a lead-out after the last)
 *   distances    how far along the curve each checkpoint is (world units)
 *   length       the full curve length
 *   size         { width, depth } of the area the path covers
 */
export function buildPathway(count) {
  const total = Math.max(1, count);
  // About 1.8 times wider than deep looks best on a wide stage.
  const columns = Math.max(1, Math.min(total, Math.ceil(Math.sqrt(total * 1.8))));
  const rows = Math.ceil(total / columns);
  const rand = seededRandom(total * 31 + 7);

  // The checkpoints, row by row; odd rows run right to left.
  const checkpoints = [];
  for (let index = 0; index < total; index += 1) {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const fromLeft = row % 2 === 0 ? column : columns - 1 - column;
    const x = (fromLeft - (columns - 1) / 2) * STEP_X + (rand() - 0.5) * 0.6;
    const z = ((rows - 1) / 2 - row) * STEP_Z + (rand() - 0.5) * 0.5;
    checkpoints.push(new Vector3(x, 0, z));
  }

  // The control points: a lead-in, the checkpoints with a bulge at each U-turn, and a lead-out.
  const controls = [];
  const first = checkpoints[0];
  controls.push(new Vector3(first.x - STEP_X * 0.9, 0, first.z + 0.4));
  checkpoints.forEach((point, index) => {
    controls.push(point.clone());
    const next = checkpoints[index + 1];
    // The end of a row: add a point outside the turn, so the path makes a round U.
    if (next && Math.floor(index / columns) !== Math.floor((index + 1) / columns)) {
      const goingRight = Math.floor(index / columns) % 2 === 0;
      controls.push(new Vector3(point.x + (goingRight ? 1 : -1) * STEP_X * 0.55, 0, (point.z + next.z) / 2));
    }
  });
  const last = checkpoints[checkpoints.length - 1];
  const lastRowRight = Math.floor((total - 1) / columns) % 2 === 0;
  controls.push(new Vector3(last.x + (lastRowRight ? 1 : -1) * STEP_X * 0.8, 0, last.z - 0.3));
  const curve = new CatmullRomCurve3(controls, false, 'centripetal');

  // The distance of each checkpoint along the curve: walk fine samples and take the closest, in order.
  const samples = 800;
  const length = curve.getLength();
  const distances = [];
  let searchFrom = 0;
  const probe = new Vector3();
  checkpoints.forEach((point) => {
    let best = searchFrom;
    let bestGap = Infinity;
    for (let step = searchFrom; step <= samples; step += 1) {
      curve.getPointAt(step / samples, probe);
      const gap = probe.distanceToSquared(point);
      if (gap < bestGap) {
        bestGap = gap;
        best = step;
      }
    }
    distances.push((best / samples) * length);
    searchFrom = best;
  });

  return {
    checkpoints,
    curve,
    distances,
    length,
    size: { width: (columns - 1) * STEP_X + STEP_X * 2.2, depth: (rows - 1) * STEP_Z + 2 },
  };
}
