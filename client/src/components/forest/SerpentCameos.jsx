// React hooks: shapes made once, refs to the meshes, clean-up.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
// useFrame runs a function on every drawn frame.
import { useFrame } from '@react-three/fiber';
// three.js: the cameo curves, the clump shape and the helpers to place the clump parts.
import { CatmullRomCurve3, Color, IcosahedronGeometry, MeshStandardMaterial, Object3D, Vector3 } from 'three';
// The serpent itself (the body, the head, the scales).
import ForestSerpent from '@/components/forest/ForestSerpent';
// The cameo plan: where each cameo happens, its curve and its cover.
import { getCameoPlan } from '@/components/forest/forestPath';

// The body length of the serpent in a cameo (world units): small, a glimpse rather than a portrait.
const CAMEO_LENGTH = 2.6;
// The parts of one foliage clump: [across, forward, up, size] for five round leaf masses.
const CLUMP_PARTS = [
  [0, 0, 0.35, 0.7],
  [0.55, 0.25, 0.28, 0.55],
  [-0.5, 0.3, 0.25, 0.5],
  [0.2, -0.5, 0.3, 0.6],
  [-0.3, -0.35, 0.5, 0.45],
];
// The dark greens of the clumps (one per part, so the clump is not flat in colour).
const CLUMP_COLORS = ['#1d3f31', '#163428', '#22483a', '#173a2d', '#1a3a30'];

/** How far out a cameo is at this moment: 0 hidden in its cover, 1 fully out. */
function outOf(cameo, index, state) {
  const progress = state.cameos[index].progress;
  // The hero cameo: the opening brings it out (peek), the first scroll takes it back (progress).
  if (cameo.at === 'start') return state.peek * (1 - progress);
  // A peek goes out in the first half and back in the second half.
  if (cameo.kind === 'peek') return 1 - Math.abs(progress * 2 - 1);
  // A cross is "out" while it is on its way.
  return progress > 0.001 && progress < 0.999 ? 1 : 0;
}

/** One cameo serpent on its short curve. The motion numbers are worked out from the story each frame. */
function Cameo({ cameo, index, state, animate }) {
  // The short curve, from the hidden start through the cover to the end.
  const curve = useMemo(() => new CatmullRomCurve3(cameo.points.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal'), [cameo]);
  const total = useMemo(() => curve.getLength(), [curve]);
  // The serpent's numbers (the same shape as on the old path): hidden until the cameo plays.
  const motionRef = useRef({ head: 0, length: CAMEO_LENGTH, mouth: 0, hop: 0, look: 0, slither: 1, hidden: true });

  useFrame((frame) => {
    const motion = motionRef.current;
    const out = outOf(cameo, index, state);
    motion.hidden = out < 0.01;
    if (motion.hidden) return;
    if (cameo.kind === 'cross') {
      // Along the whole curve, a little past its end so the tail goes into the far clump.
      motion.head = state.cameos[index].progress * (total + 0.6);
      motion.slither = 1;
      motion.look = 0;
    } else {
      // Out to the reach, then a slow, small look round while it rests (never toward the page text).
      motion.head = cameo.reach * out;
      motion.slither = out < 0.98 ? 1 : 0.2;
      motion.look = animate ? Math.sin(frame.clock.elapsedTime * 0.8) * 0.25 * out : 0;
    }
  });

  return <ForestSerpent curve={curve} motionRef={motionRef} radius={0.16} animate={animate} />;
}

/**
 * The serpent's short cameos in the forest. The serpent is a side character: it peeks out of a
 * clump of foliage in the hero, crosses the path far ahead while the camera glides between two
 * places, and peeks out once more later. It never shows while a feature panel is on screen, never
 * follows the camera or the cursor, and is always small in the picture. Each cameo starts and ends
 * in a clump of dark foliage, so it seems to come from the forest and go back into it.
 *
 * state: the story numbers (state.peek, state.cameos). animate: false stops the small movements.
 */
export default function SerpentCameos({ state, animate }) {
  const plan = useMemo(() => getCameoPlan(), []);
  const clumpsRef = useRef(null);
  // The clump shape and material, made once and freed on unmount.
  const clump = useMemo(
    () => ({
      geometry: new IcosahedronGeometry(1, 1),
      material: new MeshStandardMaterial({ roughness: 0.9, flatShading: true }),
      spots: plan.flatMap((cameo) => cameo.covers),
    }),
    [plan],
  );
  useEffect(
    () => () => {
      clump.geometry.dispose();
      clump.material.dispose();
    },
    [clump],
  );

  // Place every clump part once (they never move).
  useLayoutEffect(() => {
    const mesh = clumpsRef.current;
    if (!mesh) return;
    const helper = new Object3D();
    const color = new Color();
    let slot = 0;
    clump.spots.forEach(([x, z], spot) => {
      CLUMP_PARTS.forEach(([across, forward, up, size], part) => {
        helper.position.set(x + across, up, z + forward);
        helper.scale.set(size, size * 0.75, size);
        helper.rotation.set(0, (spot * 1.7 + part) % Math.PI, 0);
        helper.updateMatrix();
        mesh.setMatrixAt(slot, helper.matrix);
        mesh.setColorAt(slot, color.set(CLUMP_COLORS[part]));
        slot += 1;
      });
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [clump]);

  return (
    <group>
      {/* The foliage clumps the serpent hides in: one instanced draw call for all of them. */}
      <instancedMesh ref={clumpsRef} args={[clump.geometry, clump.material, clump.spots.length * CLUMP_PARTS.length]} castShadow receiveShadow />
      {plan.map((cameo, index) => (
        <Cameo key={cameo.id} cameo={cameo} index={index} state={state} animate={animate} />
      ))}
    </group>
  );
}
