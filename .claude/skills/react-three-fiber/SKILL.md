---
name: react-three-fiber
description: Build interactive 3D scenes in React with react-three-fiber (R3F) and three.js. Use when adding a 3D hero, WebGL background, product/model viewer, pointer-reactive 3D decoration, or when fixing R3F performance (frame drops, re-renders in useFrame, bundle size). Covers Canvas setup, useFrame mutation, pointer events, on-demand rendering, reduced motion, lazy loading, and how 3D fits the SkillForge UI kit.
---

# React Three Fiber (R3F)

Source: https://github.com/pmndrs/react-three-fiber (docs/API, docs/advanced/pitfalls.mdx, docs/advanced/scaling-performance.mdx). R3F is a React renderer for three.js: every three.js class is a lowercase JSX element (`<mesh>`, `<boxGeometry>`, `<meshStandardMaterial>`), constructor arguments go in `args`, and nested props use dashes (`position-x`, `rotation-y`).

Versions in this project: `three`, `@react-three/fiber` 9.x (needs React 19 `>=19 <19.4`). `@react-three/drei` (helpers like `Float`, `OrbitControls`, `Environment`, `Text`) is **not** installed: add it only after you explain why (CLAUDE.md: explain any new package first).

## When 3D is the right call

Use the same test as the `emil-design-eng` skill: how often does the user see it, and what is it for?

| Place | Decision |
| --- | --- |
| Public landing page hero, onboarding, empty states, celebrations (certificate earned) | Good fit: seen rarely, adds delight and brand |
| Dashboards, lists, forms, anything used daily | No 3D. It costs battery, bundle size and attention |
| Explaining a spatial idea (a model, a product) | Good fit, if it explains something |

3D is **decorative** unless it explains something. Decorative canvases get `aria-hidden="true"` on their wrapper, never take keyboard focus, and the page must work without them.

## Setup rules

1. **Lazy load the scene.** three.js is ~150 KB gzip. Put the canvas in its own file and load it with `React.lazy` + `<Suspense fallback={...}>` so first paint does not wait for WebGL. The fallback must take the same space (no layout shift).
2. **Cap the pixel ratio:** `dpr={[1, 1.75]}` (or `[1, 2]`). Retina phones at 3x burn the GPU.
3. **Transparent background** so Tailwind gradients show through: `gl={{ alpha: true, antialias: true }}` and do not add a `<color attach="background">`.
4. **Respect reduced motion.** Read `matchMedia('(prefers-reduced-motion: reduce)')`; if true, render a still frame: `frameloop="demand"` and skip `useFrame` motion.
5. **Pause when hidden.** Use an `IntersectionObserver` on the wrapper and switch `frameloop` to `"never"` when it is off-screen; the tab being hidden already pauses rAF.
6. **Size from the parent.** `<Canvas>` fills its parent; give the parent explicit size (`absolute inset-0` or `aspect-*`).
7. **Colours:** use the brand hex values from `client/src/index.css` (`--color-brand-*`). three.js r152+ treats hex as sRGB automatically.

```jsx
// HeroScene.jsx (lazy loaded)
import { Canvas } from '@react-three/fiber';

export default function HeroScene({ reducedMotion }) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
      camera={{ position: [0, 0, 6], fov: 45 }}
      frameloop={reducedMotion ? 'demand' : 'always'}
    >
      <ambientLight intensity={0.6} />
      <directionalLight position={[3, 4, 5]} intensity={1.4} />
      <Shapes reducedMotion={reducedMotion} />
    </Canvas>
  );
}
```

## Animation rules (from the R3F pitfalls doc)

- **Never `setState` in `useFrame`, intervals or `onPointerMove`.** Mutate refs instead. React re-renders are far too slow for 60 fps.
- **Use `delta`** so speed does not depend on the refresh rate: `ref.current.rotation.y += delta * 0.3`.
- **Ease toward targets** with `THREE.MathUtils.damp(current, target, lambda, delta)` (frame-rate independent) instead of `lerp(..., 0.1)`. This gives the spring-like follow that the Emil skills ask for on pointer-tracking decoration.
- **Do not allocate in the loop.** Create `Vector3`/`Color` once (module scope or `useMemo`) and `.set()` them.
- **Share geometries and materials** when shapes repeat; use `<instancedMesh>` for many copies.
- **Do not mount/unmount meshes to hide them**; toggle `visible`.
- **Load assets with `useLoader`** (cached) inside `<Suspense>`, never `new TextureLoader().load` in an effect.

```jsx
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils } from 'three';

function Floating({ reducedMotion, ...props }) {
  const ref = useRef(null);
  useFrame((state, delta) => {
    if (reducedMotion) return;
    const t = state.clock.elapsedTime;
    ref.current.rotation.y += delta * 0.25;
    ref.current.position.y = Math.sin(t * 0.8) * 0.15;
    // state.pointer is -1..1 over the canvas; damp gives a soft spring-like follow.
    ref.current.rotation.x = MathUtils.damp(ref.current.rotation.x, state.pointer.y * 0.4, 3, delta);
  });
  return <mesh ref={ref} {...props}>{/* geometry + material */}</mesh>;
}
```

## Pointer events

Meshes take DOM-like events: `onClick`, `onPointerOver`, `onPointerOut`, `onPointerMove`, `onPointerDown`. Call `e.stopPropagation()` so only the front object reacts. For hover, keep a boolean in a ref (or a single `useState` toggled only on over/out, which is rare, not per frame) and set `document.body.style.cursor = 'pointer'` on over, reset on out.

`state.pointer` (in `useFrame`) gives normalized pointer coords over the canvas without any handler. Note: the canvas only receives pointer events where it is on top; if HTML covers it, set `eventSource` on `<Canvas>` to a shared parent and `className="pointer-events-none"` on the overlay as needed.

## On-demand rendering

Scenes that come to rest should use `frameloop="demand"` and call `invalidate()` (from `useThree`) after a mutation. `invalidate()` only schedules a frame; calling it many times renders once.

## SkillForge checklist

- [ ] Scene file is lazy loaded; Suspense fallback has the same size (no layout shift).
- [ ] Wrapper is `aria-hidden="true"` when decorative; no information lives only in the canvas.
- [ ] Reduced motion gives a still frame; off-screen pauses the loop.
- [ ] `dpr` is capped; no allocations or `setState` inside `useFrame`.
- [ ] Colours come from the brand scale; the HTML on top still has 4.5:1 contrast.
- [ ] Responsive from 360px: on small screens use fewer or smaller objects, or hide the canvas.
- [ ] Line-by-line comments in the file (project rule), without bare Tailwind class words.
- [ ] `npm run build` passes; check the new chunk size in the build output.
