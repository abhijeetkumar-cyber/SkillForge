/**
 * The world drawn with plain CSS and SVG: a deep green and gold sky, two soft clouds and rolling
 * forest hills. It shows while the 3D world loads, and stays when the device cannot run WebGL,
 * so every page still sits in the same forest world (the landing page colours since 4.47).
 * The sky and the clouds use the sky tokens (src/tokens.css, the same colours as the 3D sky); the hills keep
 * their natural greens, like the 3D islands.
 */
export default function WorldFallback() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[linear-gradient(var(--sf-sky-top),var(--sf-sky-horizon)_78%)]">
      {/* Two soft ivory clouds made of round shapes. */}
      <div className="absolute top-[12%] left-[8%] h-10 w-40 rounded-full bg-ivory-50/40 shadow-[30px_-14px_0_6px_color-mix(in_oklab,var(--color-ivory-50)_40%,transparent)]" />
      <div className="absolute top-[22%] right-[10%] h-12 w-52 rounded-full bg-ivory-50/30 shadow-[-36px_-16px_0_8px_color-mix(in_oklab,var(--color-ivory-50)_30%,transparent)]" />
      {/* The hills: two wavy forest green shapes along the bottom of the screen. */}
      <svg className="absolute inset-x-0 bottom-0 h-[34vh] w-full" viewBox="0 0 1440 320" preserveAspectRatio="none">
        <path d="M0 190 C 240 110 420 120 660 180 S 1140 250 1440 150 V320 H0 Z" fill="#286b50" />
        <path d="M0 250 C 300 190 520 230 760 250 S 1200 210 1440 240 V320 H0 Z" fill="#173d32" />
      </svg>
    </div>
  );
}
