/*
 * The layout of the trainee's learning path: a forest trail that winds from the top of the page
 * to the bottom. Checkpoint 1 (the first course) is at the top; each next course is lower.
 * The trail goes down in the same way on every screen width:
 *   wide screens (720px and more): the checkpoints swing between the left and the right half,
 *     and each course card sits on the outer side of its checkpoint;
 *   narrow screens: the trail winds down a narrow band on the left, and the cards sit to its right.
 * Everything is plain numbers in pixels, so the SVG trail and the HTML cards line up exactly.
 */

// The width from which the wide layout is used.
export const WIDE_FROM = 720;
// The vertical distance between two checkpoints.
const STEP_WIDE = 210;
const STEP_NARROW = 190;
// The space above the first checkpoint (the "Start" sign) and below the last one (the goal).
const TOP_SPACE = 110;
const BOTTOM_SPACE = 190;
// The width of a course card, and the gap between a checkpoint and its card.
const CARD_WIDTH_WIDE = 300;
const CARD_GAP = 44;
// The narrow layout: the two x positions the trail swings between, and where the cards start.
const NARROW_X = [44, 92];
const NARROW_CARD_LEFT = 132;
// How many points of the trail are measured per curve (for the trail lengths, the tree spacing and the snake's place).
const SAMPLES_PER_CURVE = 24;

/** A small seeded random number generator, so the trees stay in the same place on every visit. */
function seededRandom(seed) {
  let value = seed % 2147483647;
  if (value <= 0) value += 2147483646;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

/** A point on a cubic Bézier curve at t (0 to 1). */
function bezierPoint(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

/** The two control points of the curve from a to b: straight down out of a, straight down into b. */
function controlsOf(a, b) {
  const pull = (b.y - a.y) * 0.55;
  return [
    { x: a.x, y: a.y + pull },
    { x: b.x, y: b.y - pull },
  ];
}

/**
 * The layout of a path with "count" checkpoints in a box "width" pixels wide.
 * Returns:
 *   wide:        true for the wide layout
 *   width, height
 *   checkpoints: [{ x, y, side: 'left' | 'right', card: { left, top, width } }] (top to bottom)
 *   start, goal: the points where the trail starts (above checkpoint 1) and ends (below the last)
 *   d:           the SVG path text of the whole trail
 *   samples:     [{ x, y, length }] points along the trail with the trail length up to each one
 *   stops:       the trail length at each checkpoint (the gold and emerald parts of the trail end there)
 *   trees:       [{ x, y, size, kind }] decoration that keeps clear of the trail and the cards
 */
export function layoutPath(count, width) {
  const wide = width >= WIDE_FROM;
  const step = wide ? STEP_WIDE : STEP_NARROW;
  // Wide: the card fits between its checkpoint (38% from the nearer edge) and that edge, with 12px to spare.
  const cardWidth = wide ? Math.min(CARD_WIDTH_WIDE, Math.round(width * 0.38) - CARD_GAP - 12) : width - NARROW_CARD_LEFT - 8;

  // The checkpoints, top to bottom. Wide: 38% and 62% of the width, in turn. Narrow: the two band positions.
  const checkpoints = Array.from({ length: count }, (_, index) => {
    const side = index % 2 === 0 ? 'left' : 'right';
    const x = wide ? Math.round(width * (side === 'left' ? 0.38 : 0.62)) : NARROW_X[index % 2];
    const y = TOP_SPACE + index * step;
    // The card: on the outer side of the checkpoint (wide), or to the right of the band (narrow).
    const left = wide ? (side === 'left' ? x - CARD_GAP - cardWidth : x + CARD_GAP) : NARROW_CARD_LEFT;
    return { x, y, side, card: { left: Math.max(8, left), top: y - 44, width: cardWidth } };
  });

  // The start (above the first checkpoint) and the goal (below the last one), in the middle of the trail.
  const middle = wide ? Math.round(width / 2) : (NARROW_X[0] + NARROW_X[1]) / 2;
  const start = { x: middle, y: 24 };
  const lastY = checkpoints.at(-1)?.y ?? TOP_SPACE;
  const goal = { x: middle, y: lastY + 120 };
  const height = lastY + BOTTOM_SPACE;

  // The trail: start -> checkpoint 1 -> ... -> last -> goal, as smooth curves that leave and enter going down.
  const nodes = [start, ...checkpoints, goal];
  let d = `M ${start.x} ${start.y}`;
  const samples = [{ x: start.x, y: start.y, length: 0 }];
  const stops = [];
  for (let index = 1; index < nodes.length; index += 1) {
    const a = nodes[index - 1];
    const b = nodes[index];
    const [c1, c2] = controlsOf(a, b);
    d += ` C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${b.x} ${b.y}`;
    // Measure the curve with short straight pieces.
    for (let sample = 1; sample <= SAMPLES_PER_CURVE; sample += 1) {
      const point = bezierPoint(a, c1, c2, b, sample / SAMPLES_PER_CURVE);
      const previous = samples.at(-1);
      samples.push({ ...point, length: previous.length + Math.hypot(point.x - previous.x, point.y - previous.y) });
    }
    // The trail length at this checkpoint (the goal is not a checkpoint).
    if (index <= checkpoints.length) stops.push(samples.at(-1).length);
  }

  return { wide, width, height, checkpoints, start, goal, d, samples, stops, totalLength: samples.at(-1).length, trees: treesFor({ width, height, wide, checkpoints, samples, cardWidth }) };
}

/** Decoration trees on free ground: not on the trail, not under a card, not on a checkpoint. */
function treesFor({ width, height, wide, checkpoints, samples, cardWidth }) {
  const random = seededRandom(Math.round(width) * 31 + checkpoints.length * 7 + 11);
  const trees = [];
  // The boxes the trees keep clear of: each card, with a margin.
  const cards = checkpoints.map((point) => ({ left: point.card.left - 16, right: point.card.left + cardWidth + 16, top: point.card.top - 18, bottom: point.card.top + 128 }));
  // Try points on a loose grid with jitter; keep the ones on free ground.
  const gap = wide ? 74 : 58;
  for (let y = 20; y < height - 10; y += gap) {
    for (let x = 14; x < width - 14; x += gap) {
      const px = x + (random() - 0.5) * gap * 0.8;
      const py = y + (random() - 0.5) * gap * 0.8;
      // Narrow screens: trees only on the far left edge and between the band and the cards.
      if (!wide && px > NARROW_X[1] + 40) continue;
      const nearTrail = samples.some((point) => Math.hypot(point.x - px, point.y - py) < (wide ? 46 : 30));
      const underCard = cards.some((box) => px > box.left && px < box.right && py > box.top && py < box.bottom);
      if (nearTrail || underCard || random() < 0.35) continue;
      trees.push({ x: Math.round(px), y: Math.round(py), size: wide ? 26 + random() * 22 : 18 + random() * 10, kind: random() < 0.6 ? 'pine' : 'round' });
    }
  }
  // Draw from the top down, so lower trees overlap the ones behind them.
  return trees.sort((a, b) => a.y - b.y);
}

/**
 * The point at a trail length (0 = the start), and the direction of the trail there (radians).
 * Used to place the snake and its body parts on the trail. Lengths outside the trail are clamped.
 */
export function pointAt(layout, length) {
  const { samples } = layout;
  // Keep the length on the trail.
  const target = Math.max(0, Math.min(length, layout.totalLength));
  // Binary search: the first sample at or after the length.
  let low = 0;
  let high = samples.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (samples[mid].length < target) low = mid + 1;
    else high = mid;
  }
  // Mix the two samples around the length.
  const b = samples[low];
  const a = samples[Math.max(0, low - 1)];
  const span = b.length - a.length || 1;
  const t = (target - a.length) / span;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x) };
}
