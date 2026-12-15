/*
 * The drawn parts of the forest path (SVG, decoration only: the course cards carry the meaning).
 * Trees, the trail, the start sign, the goal flag, the checkpoint stones, the golden apple, the leaf
 * burst, the unlock ripple and the fireflies. These are the original shapes of the path; since 4.47 they
 * use the landing page colours (deep forest, emerald, sage, ivory and champagne gold) and thin outlines.
 * Every part is a plain SVG group, so the page needs no WebGL and works with reduce motion.
 */

// The colours of the drawing (the landing page palette). Each is a token (index.css or src/tokens.css).
// The bark keeps its natural brown.
export const PATH_COLORS = {
  outline: 'var(--sf-path-outline)',
  forest: 'var(--color-forest-900)',
  darkForest: 'var(--color-forest-950)',
  emerald: 'var(--color-forest-700)',
  emeraldLight: 'var(--sf-brand-light)',
  sage: 'var(--color-forest-100)',
  sageMuted: 'var(--color-grass-300)',
  ivory: 'var(--color-ivory-50)',
  gold: 'var(--color-gold-500)',
  softGold: 'var(--color-gold-200)',
  bark: '#4a3826',
  barkLight: '#6b5236',
  // The tree crowns, the trail and the locked stone (its fill and its number).
  crown: 'var(--color-brand-700)',
  trail: 'var(--sf-path-trail)',
  lockedFill: 'var(--sf-path-locked)',
  lockedText: 'var(--sf-path-locked-text)',
};

// The fill and text colour of each checkpoint stone by state.
const STONE_LOOKS = {
  completed: { fill: PATH_COLORS.gold, text: PATH_COLORS.darkForest },
  current: { fill: PATH_COLORS.emerald, text: PATH_COLORS.ivory },
  open: { fill: PATH_COLORS.sage, text: PATH_COLORS.forest },
  locked: { fill: PATH_COLORS.lockedFill, text: PATH_COLORS.lockedText },
};

/**
 * One tree: a pine (three stacked triangles) or a round tree (a ball on a trunk).
 * The crown sways a little in the wind (CSS "path-sway", still with reduce motion); each tree gets its
 * own delay from its place, so the forest never moves in step.
 */
export function Tree({ x, y, size, kind }) {
  // The trunk height and width follow the tree size.
  const trunk = size * 0.28;
  // A delay and a length of the sway from the tree's place (the same on every visit).
  const sway = { animationDelay: `${-((x * 7 + y * 3) % 60) / 10}s`, animationDuration: `${5 + ((x + y) % 4)}s` };
  if (kind === 'pine') {
    return (
      <g transform={`translate(${x} ${y})`}>
        {/* A soft shadow on the ground. */}
        <ellipse cx="0" cy={trunk} rx={size * 0.42} ry={size * 0.1} fill="#000" opacity="0.28" />
        <rect x={-size * 0.07} y={-trunk * 0.2} width={size * 0.14} height={trunk * 1.2} rx="1.5" fill={PATH_COLORS.bark} />
        {/* Three layers of needles, the lowest one widest and darkest; they sway together. */}
        <g className="path-sway" style={sway}>
          <path d={`M ${-size * 0.45} 0 L 0 ${-size * 0.55} L ${size * 0.45} 0 Z`} fill={PATH_COLORS.darkForest} stroke={PATH_COLORS.outline} strokeWidth="1.5" strokeLinejoin="round" />
          <path d={`M ${-size * 0.36} ${-size * 0.3} L 0 ${-size * 0.8} L ${size * 0.36} ${-size * 0.3} Z`} fill={PATH_COLORS.crown} stroke={PATH_COLORS.outline} strokeWidth="1.5" strokeLinejoin="round" />
          <path d={`M ${-size * 0.26} ${-size * 0.6} L 0 ${-size * 1.02} L ${size * 0.26} ${-size * 0.6} Z`} fill={PATH_COLORS.emerald} stroke={PATH_COLORS.outline} strokeWidth="1.5" strokeLinejoin="round" />
          {/* A touch of gold light on the tip, as if the sun reaches it. */}
          <path d={`M ${-size * 0.06} ${-size * 0.9} L 0 ${-size * 1.02} L ${size * 0.06} ${-size * 0.9} Z`} fill={PATH_COLORS.softGold} opacity="0.55" />
        </g>
      </g>
    );
  }
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy={trunk} rx={size * 0.4} ry={size * 0.1} fill="#000" opacity="0.28" />
      <rect x={-size * 0.07} y={-trunk * 0.4} width={size * 0.14} height={trunk * 1.4} rx="1.5" fill={PATH_COLORS.barkLight} stroke={PATH_COLORS.outline} strokeWidth="1" />
      {/* The crown and its sunny patch sway together. */}
      <g className="path-sway" style={sway}>
        <circle cx="0" cy={-size * 0.42} r={size * 0.4} fill={PATH_COLORS.crown} stroke={PATH_COLORS.outline} strokeWidth="1.5" />
        {/* A light patch on the crown, where the golden light hits it. */}
        <circle cx={-size * 0.13} cy={-size * 0.55} r={size * 0.13} fill={PATH_COLORS.emeraldLight} />
        <circle cx={-size * 0.17} cy={-size * 0.6} r={size * 0.05} fill={PATH_COLORS.softGold} opacity="0.5" />
      </g>
    </g>
  );
}

/**
 * The trail: a dark edge, the forest ground path, the emerald part up to the current course, the gold
 * part over the completed courses (goldRef lets the scene grow it) and a dashed sage centre line.
 *   gold: the trail length the gold reaches. current: the trail length of the current course.
 */
export function Trail({ d, gold, current, total, goldRef }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke="#000" strokeOpacity="0.3" strokeWidth="34" />
      <path d={d} stroke={PATH_COLORS.trail} strokeWidth="28" />
      {/* The emerald part: from the start to the current course (the gold covers the completed part). */}
      <path d={d} stroke={PATH_COLORS.emerald} strokeOpacity="0.75" strokeWidth="28" strokeDasharray={`${current} ${total + 10}`} />
      {/* The gold part: a soft glow and the gold road, drawn with a dash as long as the completed length. */}
      <g ref={goldRef}>
        <path d={d} stroke={PATH_COLORS.softGold} strokeOpacity="0.22" strokeWidth="38" strokeDasharray={`${gold} ${total + 10}`} />
        <path d={d} stroke={PATH_COLORS.gold} strokeWidth="28" strokeDasharray={`${gold} ${total + 10}`} />
      </g>
      {/* The dashed centre line over the whole trail. */}
      <path d={d} stroke={PATH_COLORS.sageMuted} strokeOpacity="0.7" strokeWidth="2.5" strokeDasharray="2 12" />
    </g>
  );
}

/** The "Start" sign above checkpoint 1: a gold board on a wooden post. */
export function StartSign({ x, y }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-2.5" y="0" width="5" height="26" fill={PATH_COLORS.bark} />
      <rect x="-30" y="-14" width="60" height="22" rx="6" fill={PATH_COLORS.gold} stroke={PATH_COLORS.outline} strokeWidth="1.5" />
      <text x="0" y="2" textAnchor="middle" fontSize="12" fontWeight="600" fill={PATH_COLORS.darkForest} className="font-sans">Start</text>
    </g>
  );
}

/** The goal under the last checkpoint: a flag on a small hill (a gold flag once the path is complete). */
export function GoalFlag({ x, y, reached }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="14" rx="44" ry="12" fill={PATH_COLORS.emerald} stroke={PATH_COLORS.outline} strokeWidth="1.5" />
      <rect x="-2" y="-40" width="4" height="54" fill={PATH_COLORS.ivory} />
      <path d="M 2 -40 L 34 -30 L 2 -20 Z" fill={reached ? PATH_COLORS.gold : PATH_COLORS.sage} stroke={PATH_COLORS.outline} strokeWidth="1.5" strokeLinejoin="round" />
    </g>
  );
}

/**
 * One checkpoint stone with its number: a gold stone with a tick when completed, an emerald stone with a
 * soft gold pulse for the current course, a sage stone ahead, a dark stone with a lock when locked,
 * and an hourglass while handed-in work waits for the trainer.
 */
export function CheckpointStone({ x, y, number, state, awaiting }) {
  const look = STONE_LOOKS[state] ?? STONE_LOOKS.open;
  return (
    <g transform={`translate(${x} ${y})`}>
      {/* A completed stone has a soft gold glow round it. */}
      {state === 'completed' && <circle r="36" fill={PATH_COLORS.gold} opacity="0.16" />}
      {/* The current checkpoint glows: a pulsing gold circle (CSS; still with reduce motion). */}
      {state === 'current' && <circle r="34" fill="none" stroke={PATH_COLORS.gold} strokeWidth="4" className="path-pulse" />}
      <circle r="27" cy="4" fill="#000" opacity="0.35" />
      <circle r="27" fill={look.fill} stroke={PATH_COLORS.outline} strokeWidth="2" />
      {state === 'completed' && <path d="M -10 1 L -3 8 L 11 -7" fill="none" stroke={look.text} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
      {state === 'locked' && (
        <g stroke={look.text} strokeWidth="3" fill="none" strokeLinecap="round">
          <rect x="-9" y="-3" width="18" height="14" rx="3" fill={look.text} stroke="none" />
          <path d="M -5.5 -3 V -8 a 5.5 5.5 0 0 1 11 0 V -3" />
        </g>
      )}
      {/* Waiting for review: an hourglass in place of the number. */}
      {state !== 'completed' && state !== 'locked' && awaiting && (
        <path d="M -7 -10 H 7 M -7 10 H 7 M -5 -10 C -5 -3, 5 -3, 5 0 C 5 3, -5 3, -5 10 M 5 -10 C 5 -3, -5 -3, -5 0 C -5 3, 5 3, 5 10" fill="none" stroke={look.text} strokeWidth="2.2" strokeLinecap="round" />
      )}
      {(state === 'current' || state === 'open') && !awaiting && (
        <text y="7" textAnchor="middle" fontSize="20" fontWeight="500" fill={look.text} className="font-serif">{number}</text>
      )}
    </g>
  );
}

/** A golden apple with a leaf: the snake eats it when the course is completed. */
export function Apple({ x, y }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {/* A soft gold glow round the apple. */}
      <circle r="18" fill={PATH_COLORS.softGold} opacity="0.18" />
      <path d="M 0 -9 C 9 -15, 17 -4, 12 6 C 9 13, 3 14, 0 11 C -3 14, -9 13, -12 6 C -17 -4, -9 -15, 0 -9 Z" fill={PATH_COLORS.gold} stroke={PATH_COLORS.outline} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M 0 -9 Q 1 -15 3 -17" stroke={PATH_COLORS.bark} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M 3 -14 Q 10 -19 13 -13 Q 7 -10 3 -14 Z" fill={PATH_COLORS.emeraldLight} stroke={PATH_COLORS.outline} strokeWidth="1" />
      <ellipse cx="-5" cy="-3" rx="2.5" ry="4" fill={PATH_COLORS.ivory} opacity="0.7" />
    </g>
  );
}

/** The burst where the apple was eaten: gold and emerald leaves fly out and fade (CSS "path-burst"). */
export function LeafBurst({ x, y }) {
  // Where each leaf flies to, and its colour.
  const leaves = [[-26, -20, PATH_COLORS.gold], [24, -22, PATH_COLORS.emeraldLight], [-18, 18, PATH_COLORS.softGold], [20, 16, PATH_COLORS.gold], [0, -30, PATH_COLORS.emeraldLight], [-30, 2, PATH_COLORS.softGold], [30, 0, PATH_COLORS.gold]];
  return (
    <g transform={`translate(${x} ${y})`}>
      {leaves.map(([dx, dy, fill]) => (
        <circle key={`${dx}${dy}`} r="4" fill={fill} stroke={PATH_COLORS.outline} strokeWidth="1" className="path-burst" style={{ '--burst-x': `${dx}px`, '--burst-y': `${dy}px` }} />
      ))}
    </g>
  );
}

/** A gold ripple at a course that has just opened: two circles grow and fade (CSS "path-ripple", three times). */
export function UnlockRipple({ x, y }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="30" fill="none" stroke={PATH_COLORS.gold} strokeWidth="3" className="path-ripple" />
      <circle r="30" fill="none" stroke={PATH_COLORS.softGold} strokeWidth="2" className="path-ripple" style={{ animationDelay: '0.45s' }} />
    </g>
  );
}

/** Fireflies: small gold lights that drift and glow in the forest (CSS "path-firefly"; none with reduce motion). */
export function Fireflies({ points }) {
  return (
    <g>
      {points.map((point) => (
        <circle
          key={`${point.x}-${point.y}`}
          cx={point.x}
          cy={point.y}
          r="2"
          fill={PATH_COLORS.softGold}
          className="path-firefly"
          style={{ '--fx': `${point.dx}px`, '--fy': `${point.dy}px`, animationDelay: `${point.delay}s`, animationDuration: `${point.duration}s` }}
        />
      ))}
    </g>
  );
}
