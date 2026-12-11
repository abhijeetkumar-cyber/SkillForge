// useMemo makes helper objects once; useRef holds the meshes changed every frame.
import { useMemo, useRef } from 'react';
// useFrame runs a function on every drawn frame.
import { useFrame } from '@react-three/fiber';
// BackSide draws the inside faces (for the ink outline); Color, Object3D and Vector3 are maths helpers.
import { BackSide, Color, Object3D, Vector3 } from 'three';
// Cartoon shading and colours.
import { WORLD_COLORS, getToonGradient } from '@/components/world/toon';

// The most body parts the snake can draw.
const MAX_PARTS = 120;
// The snake colours (the landing palette): an emerald body with champagne gold stripes, a lighter head.
const BODY = '#2f7a56';
const STRIPE = '#c6a15b';
const HEAD = '#3f8a68';
// How thick the ink outline is, as a size factor of each part.
const OUTLINE = 1.13;
// The up direction.
const UP = new Vector3(0, 1, 0);

/**
 * The SkillForge snake: a cute cartoon character whose body follows a path.
 * It is never a game control: its place and length come from real progress.
 *
 * curve:     a three.js curve (for example CatmullRomCurve3) the body lies on.
 * motionRef: a ref to { head, length, mouth, hop }:
 *              head   distance of the head along the curve, in world units
 *              length body length in world units (it grows after each completed course)
 *              mouth  0 closed to 1 wide open (for eating)
 *              hop    0 to 1, a happy jump of the whole body
 *              look   optional: the head turns left or right by this angle (radians)
 *              slither optional, 0 to 1: 0 is the idle wiggle; 1 is a travelling slither, where the
 *                     S-wave stays fixed on the ground and the body follows it (the forest homepage)
 *            GSAP or a parent changes these numbers; the snake reads them every frame.
 * radius:    body thickness. animate: false stops the idle wiggle, blinking and tongue.
 */
export default function SnakeCharacter({ curve, motionRef, radius = 0.3, animate = true }) {
  const bodyRef = useRef(null);
  const outlineRef = useRef(null);
  const headRef = useRef(null);
  const eyesRef = useRef(null);
  const tongueRef = useRef(null);
  const mouthRef = useRef(null);
  const gradient = getToonGradient();

  // Helpers reused every frame, and the curve length (measured once per curve).
  const tools = useMemo(
    () => ({
      helper: new Object3D(),
      point: new Vector3(),
      tangent: new Vector3(),
      side: new Vector3(),
      look: new Vector3(),
      body: new Color(BODY),
      stripe: new Color(STRIPE),
      length: curve.getLength(),
    }),
    [curve],
  );

  /** The place and direction at a distance along the curve. Before the start, it goes straight back. */
  function sample(distance, point, tangent) {
    const total = tools.length;
    // A closed loop (the mascot's track): wrap the distance round the loop.
    if (curve.closed) {
      const wrapped = ((distance % total) + total) % total;
      curve.getPointAt(wrapped / total, point);
      curve.getTangentAt(wrapped / total, tangent);
      return;
    }
    if (distance >= 0) {
      const u = Math.min(1, distance / total);
      curve.getPointAt(u, point);
      curve.getTangentAt(u, tangent);
    } else {
      curve.getPointAt(0, point);
      curve.getTangentAt(0, tangent);
      point.addScaledVector(tangent, distance);
    }
  }

  useFrame((state) => {
    const motion = motionRef.current;
    const body = bodyRef.current;
    const outline = outlineRef.current;
    const head = headRef.current;
    if (!motion || !body || !outline || !head) return;
    const time = state.clock.elapsedTime;
    const { helper, point, tangent, side, look } = tools;
    // Parts sit closer than their size, so the body looks smooth and round.
    const spacing = radius * 0.72;
    const count = Math.min(MAX_PARTS, Math.max(3, Math.floor(motion.length / spacing) + 1));
    const headDistance = curve.closed ? motion.head : Math.min(motion.head, tools.length);
    // A happy hop lifts the whole snake with a small wave from head to tail.
    const hop = motion.hop ?? 0;

    for (let index = 0; index < count; index += 1) {
      sample(headDistance - index * spacing, point, tangent);
      // The side direction, for the idle wiggle (a slow S-wave along the body).
      side.crossVectors(tangent, UP).normalize();
      // The slither: a wave fixed on the ground, so each part follows the S-curve of the part ahead.
      const slither = motion.slither ?? 0;
      const idleWave = Math.sin(time * 2.6 - index * 0.45) * radius * 0.28;
      const groundWave = Math.sin((headDistance - index * spacing) * 2.2) * radius * 0.85;
      const wiggle = animate ? (idleWave * (1 - slither) + groundWave * slither) * Math.min(1, index / 4) : 0;
      point.addScaledVector(side, wiggle);
      // Thick at the neck, thin at the tail tip.
      const along = count > 1 ? index / (count - 1) : 0;
      const size = radius * (1 - 0.6 * along ** 1.5);
      const lift = hop * Math.max(0, Math.sin(Math.PI * (1 - along))) * radius * 3;
      helper.position.set(point.x, point.y + size + lift, point.z);
      helper.rotation.set(0, 0, 0);
      helper.scale.setScalar(size);
      helper.updateMatrix();
      body.setMatrixAt(index, helper.matrix);
      // The outline: the same ball a little bigger, drawn inside out in ink.
      helper.scale.setScalar(size * OUTLINE);
      helper.updateMatrix();
      outline.setMatrixAt(index, helper.matrix);
      // Stripes: every fourth part is champagne gold.
      body.setColorAt(index, index % 4 === 2 ? tools.stripe : tools.body);

      if (index === 0) {
        // The head sits on the first part and looks along the path.
        head.position.set(point.x, point.y + size * 1.1 + lift, point.z);
        look.copy(head.position).add(tangent);
        head.lookAt(look);
        // It nods a little when idle, and grows a bit when the mouth opens.
        const nod = animate ? Math.sin(time * 2) * 0.06 : 0;
        head.rotateX(nod);
        // It turns to look at something (the forest homepage turns it toward a lit place).
        if (motion.look) head.rotateY(motion.look);
        head.scale.setScalar(1 + (motion.mouth ?? 0) * 0.18);
      }
    }
    body.count = count;
    outline.count = count;
    body.instanceMatrix.needsUpdate = true;
    outline.instanceMatrix.needsUpdate = true;
    if (body.instanceColor) body.instanceColor.needsUpdate = true;

    // Blink: the eyes close for a moment about every 4 seconds.
    if (eyesRef.current) {
      const blink = animate && time % 4 < 0.12 ? 0.15 : 1;
      eyesRef.current.scale.y = blink;
    }
    // The tongue flicks out now and then (or when the mouth opens).
    if (tongueRef.current) {
      const flick = animate ? Math.max(0, Math.sin(time * 5)) * (time % 3 < 0.9 ? 1 : 0) : 0;
      tongueRef.current.scale.z = 0.01 + Math.max(flick, motion.mouth ?? 0);
    }
    // The mouth: a dark oval that opens wide for eating.
    if (mouthRef.current) mouthRef.current.scale.y = 0.08 + (motion.mouth ?? 0) * 0.9;
  });

  // Head sizes, from the body radius.
  const headSize = radius * 1.55;
  return (
    <group>
      {/* The body parts, then their ink outlines (inside faces, slightly bigger). */}
      <instancedMesh ref={bodyRef} args={[undefined, undefined, MAX_PARTS]} castShadow frustumCulled={false}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshToonMaterial gradientMap={gradient} />
      </instancedMesh>
      <instancedMesh ref={outlineRef} args={[undefined, undefined, MAX_PARTS]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 8]} />
        <meshBasicMaterial color={WORLD_COLORS.ink} side={BackSide} />
      </instancedMesh>

      {/* The head. Its front is +z (lookAt turns +z toward the path ahead). */}
      <group ref={headRef}>
        <mesh scale={[headSize * 1.05, headSize * 0.85, headSize * 1.2]} castShadow>
          <sphereGeometry args={[1, 24, 18]} />
          <meshToonMaterial color={HEAD} gradientMap={gradient} />
        </mesh>
        <mesh scale={[headSize * 1.05 * OUTLINE, headSize * 0.85 * OUTLINE, headSize * 1.2 * OUTLINE]}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshBasicMaterial color={WORLD_COLORS.ink} side={BackSide} />
        </mesh>
        {/* Two big eyes on top, each a white ball, a dark pupil and a white shine. */}
        <group ref={eyesRef} position={[0, headSize * 0.62, headSize * 0.35]}>
          {[-1, 1].map((eyeSide) => (
            <group key={eyeSide} position={[eyeSide * headSize * 0.48, 0, 0]}>
              <mesh>
                <sphereGeometry args={[headSize * 0.38, 16, 12]} />
                <meshToonMaterial color="#ffffff" gradientMap={gradient} />
              </mesh>
              <mesh position={[0, 0, headSize * 0.24]}>
                <sphereGeometry args={[headSize * 0.2, 12, 10]} />
                <meshBasicMaterial color={WORLD_COLORS.ink} />
              </mesh>
              <mesh position={[headSize * 0.07, headSize * 0.08, headSize * 0.4]}>
                <sphereGeometry args={[headSize * 0.06, 8, 6]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
            </group>
          ))}
        </group>
        {/* Rosy cheeks. */}
        {[-1, 1].map((cheekSide) => (
          <mesh key={cheekSide} position={[cheekSide * headSize * 0.72, headSize * 0.05, headSize * 0.7]} scale={[1, 0.6, 0.4]}>
            <sphereGeometry args={[headSize * 0.18, 10, 8]} />
            <meshBasicMaterial color="#e0a88c" />
          </mesh>
        ))}
        {/* The mouth: a dark oval on the front that opens (scale y) for eating. */}
        <mesh ref={mouthRef} position={[0, -headSize * 0.18, headSize * 1.12]} scale={[1, 0.08, 0.3]}>
          <sphereGeometry args={[headSize * 0.42, 14, 10]} />
          <meshBasicMaterial color="#2a1610" />
        </mesh>
        {/* The forked tongue (two thin red sticks) that flicks out of the mouth. */}
        <group ref={tongueRef} position={[0, -headSize * 0.2, headSize * 1.15]}>
          {[-1, 1].map((fork) => (
            <mesh key={fork} position={[fork * 0.04, 0, headSize * 0.35]} rotation={[0, fork * 0.25, 0]}>
              <boxGeometry args={[0.04, 0.03, headSize * 0.7]} />
              <meshBasicMaterial color={WORLD_COLORS.roof} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}
