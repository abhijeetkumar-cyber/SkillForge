// cn joins class names.
import { cn } from '@/lib/cn';

// Fixed spots for the glowing fireflies of the drawn forest: [left %, top %, delay ms].
const FIREFLIES = [
  [12, 58, 0], [22, 70, 900], [34, 62, 400], [46, 74, 1600], [58, 66, 700], [68, 72, 1200], [78, 60, 300], [88, 68, 1900],
  [8, 80, 2200], [52, 82, 1400], [30, 84, 600], [92, 80, 1000],
];

/** One row of pine trees as an SVG path along the bottom of the screen. */
function PineRow({ color, height, offset, className }) {
  // Pines every 60 units, with a small change of height, across a 1440-wide picture.
  let path = 'M0 320 ';
  for (let x = -offset; x < 1500; x += 60) {
    const top = 320 - height - ((x * 7) % 40);
    path += `L${x} 320 L${x + 30} ${top} L${x + 60} 320 `;
  }
  path += 'L1440 320 Z';
  return (
    <svg className={cn('absolute inset-x-0 bottom-0 w-full', className)} viewBox="0 0 1440 320" preserveAspectRatio="none" aria-hidden="true">
      <path d={path} fill={color} />
    </svg>
  );
}

/**
 * The forest drawn with CSS and SVG, in the landing palette: a deep green dusk, a soft column of
 * champagne light through the trees, three rows of pines and a few small lights. It shows while the
 * 3D forest loads, and it is the whole picture when the device has no WebGL, is a slow device, or
 * the visitor asked for less motion (then the lights stay still).
 */
export default function ForestFallback({ className }) {
  return (
    <div aria-hidden="true" className={cn('overflow-hidden bg-[linear-gradient(#0b1512,#102b24_58%,#163a2f)]', className)}>
      {/* A few faint stars: small dots drawn with repeating radial gradients. */}
      <div className="absolute inset-0 opacity-40 [background-image:radial-gradient(1px_1px_at_20px_30px,#f2efe6,transparent),radial-gradient(1px_1px_at_160px_90px,#f2efe6,transparent)] [background-size:280px_160px]" />
      {/* The column of light that falls through the trees, from the top right. */}
      <div className="absolute inset-0 bg-[radial-gradient(60%_90%_at_72%_-10%,rgb(198_168_117/0.22),transparent_65%)]" />
      {/* Three rows of pines: far (misty green), middle, near (darkest). */}
      <PineRow color="#1d4637" height={150} offset={10} className="h-[34%]" />
      <PineRow color="#14322a" height={120} offset={40} className="h-[26%]" />
      <PineRow color="#0b1512" height={90} offset={25} className="h-[18%]" />
      {/* Low mist over the trees, so the rows melt into the ground. */}
      <div className="absolute inset-x-0 bottom-0 h-[40%] bg-[linear-gradient(transparent,rgb(11_21_18/0.85))]" />
      {/* Small lights. float-bob moves them slowly (they stay still with less motion). */}
      {FIREFLIES.map(([left, top, delay]) => (
        <span
          key={`${left}-${top}`}
          className="float-bob absolute size-1 rounded-full bg-champagne shadow-[0_0_10px_3px_rgb(198_168_117/0.45)]"
          style={{ left: `${left}%`, top: `${top}%`, '--delay': `${delay}ms` }}
        />
      ))}
    </div>
  );
}
