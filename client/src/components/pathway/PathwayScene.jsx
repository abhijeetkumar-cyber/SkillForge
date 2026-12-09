// React hooks: state for what the scene shows, refs for moving numbers, effects for the timelines.
import { useEffect, useMemo, useRef, useState } from 'react';
// Canvas makes the WebGL area; useFrame runs every frame; useThree gives the camera and size.
import { Canvas, useFrame, useThree } from '@react-three/fiber';
// Vector3 is a 3D point.
import { Vector3 } from 'three';
// GSAP runs the eat-and-grow timeline.
import gsap from 'gsap';
// The pathway parts.
import Apple3D from '@/components/pathway/Apple3D';
import Checkpoint3D from '@/components/pathway/Checkpoint3D';
import PathRibbon from '@/components/pathway/PathRibbon';
import PathwayConfetti from '@/components/pathway/PathwayConfetti';
import PathwayGround from '@/components/pathway/PathwayGround';
// The snake character, and the world colours.
import SnakeCharacter from '@/components/world/SnakeCharacter';
import { WORLD_COLORS, getToonGradient } from '@/components/world/toon';

// The snake length with nothing completed, and how much it grows per completed checkpoint.
const BASE_LENGTH = 2.2;
const GROWTH = 0.8;

/** Where the snake head rests when "done" checkpoints are complete: just before the next one, or past the last. */
function restHead(done, distances, length) {
  if (done < distances.length) return Math.max(0.6, distances[done] - 1.35);
  return Math.min(length - 0.2, distances[distances.length - 1] + 1.1);
}

/** Frames the whole pathway for the canvas shape, with a slow gentle sway. */
function StageCamera({ size, animate }) {
  const camera = useThree((state) => state.camera);
  const canvas = useThree((state) => state.size);
  useFrame((state) => {
    const aspect = canvas.width / Math.max(1, canvas.height);
    const halfFov = ((camera.fov / 2) * Math.PI) / 180;
    // The distance at which both the width and the (tilted) depth fit, with a margin.
    const fitWidth = (size.width / 2 + 3.2) / (Math.tan(halfFov) * aspect);
    const fitDepth = ((size.depth + 7) * 0.72) / 2 / Math.tan(halfFov);
    const distance = Math.max(fitWidth, fitDepth) * 1.02;
    const sway = animate ? Math.sin(state.clock.elapsedTime * 0.25) * 0.05 : 0;
    const tilt = 0.95;
    camera.position.set(Math.sin(sway) * distance * Math.cos(tilt), Math.sin(tilt) * distance, Math.cos(sway) * distance * Math.cos(tilt));
    camera.lookAt(0, -0.6, 0.4);
  });
  return null;
}

/** Moves each label element over its checkpoint on screen (no React re-render). */
function LabelTracker({ checkpoints, labelRefs }) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const point = useMemo(() => new Vector3(), []);
  useFrame(() => {
    checkpoints.forEach((checkpoint, index) => {
      const element = labelRefs.current[index];
      if (!element) return;
      // The point over the checkpoint, turned into screen pixels.
      point.set(checkpoint.x, 2.2, checkpoint.z).project(camera);
      const x = ((point.x + 1) / 2) * size.width;
      const y = ((1 - point.y) / 2) * size.height;
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      element.style.opacity = point.z < 1 ? '1' : '0';
    });
  });
  return null;
}

/** The start sign at the beginning of the path, and a gold trophy at its end. */
function PathEnds({ curve }) {
  const gradient = getToonGradient();
  const start = useMemo(() => curve.getPointAt(0.0, new Vector3()), [curve]);
  const end = useMemo(() => curve.getPointAt(1, new Vector3()), [curve]);
  return (
    <group>
      <group position={[start.x - 0.6, 0, start.z - 0.9]}>
        <mesh position={[0, 0.6, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.07, 1.2, 6]} />
          <meshToonMaterial color={WORLD_COLORS.woodDark} gradientMap={gradient} />
        </mesh>
        <mesh position={[0.2, 1.05, 0]} castShadow>
          <boxGeometry args={[0.8, 0.36, 0.06]} />
          <meshToonMaterial color={WORLD_COLORS.wood} gradientMap={gradient} />
        </mesh>
      </group>
      {/* The trophy: a gold cup on a small stand, waiting at the end of the path. */}
      <group position={[end.x, 0, end.z]}>
        <mesh position={[0, 0.2, 0]} castShadow>
          <boxGeometry args={[0.7, 0.4, 0.7]} />
          <meshToonMaterial color={WORLD_COLORS.rock} gradientMap={gradient} />
        </mesh>
        <mesh position={[0, 0.75, 0]} castShadow>
          <cylinderGeometry args={[0.38, 0.18, 0.6, 12]} />
          <meshToonMaterial color={WORLD_COLORS.sun} gradientMap={gradient} />
        </mesh>
        <mesh position={[0, 0.48, 0]}>
          <cylinderGeometry args={[0.08, 0.08, 0.2, 8]} />
          <meshToonMaterial color={WORLD_COLORS.sun} gradientMap={gradient} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Everything inside the pathway canvas, and the director of the snake:
 * when the number of completed checkpoints goes up, the snake slides to each new apple,
 * opens its mouth, eats it, grows, hops, and the checkpoint raises its flag.
 * The data decides; the animation only shows what the service already saved.
 */
function PathwayWorld({ layout, checkpoints, seenCount, onSeen, onEatingChange, labelRefs, hoverRef, animate }) {
  const { curve, distances, length, size } = layout;
  const total = checkpoints.length;
  // The real number of completed checkpoints (they come first in the list).
  const completed = checkpoints.filter((checkpoint) => checkpoint.status === 'completed').length;
  // What the scene shows as done (it catches up with "completed" through the eat timeline).
  const [shownDone, setShownDone] = useState(() => Math.min(seenCount, completed));
  // The checkpoint whose apple is being eaten now, or null.
  const [eating, setEating] = useState(null);
  // The snake motion numbers, read every frame by the snake.
  const motionRef = useRef({ head: restHead(shownDone, distances, length), length: BASE_LENGTH + shownDone * GROWTH, mouth: 0, hop: 0 });
  // One size number per apple, so the timeline can make the eaten one smaller.
  const appleScales = useRef({});
  const burstsRef = useRef([]);
  const doneRef = useRef(shownDone);
  // The latest "eating started / ended" callback, kept in a ref so a new function does not restart the timeline.
  const eatingChangeRef = useRef(onEatingChange);
  useEffect(() => {
    eatingChangeRef.current = onEatingChange;
  }, [onEatingChange]);

  // Completed count went up: play the eat timeline (or jump there when motion is off).
  useEffect(() => {
    const from = doneRef.current;
    if (completed === from) return undefined;
    const motion = motionRef.current;
    if (!animate || completed < from) {
      // Jump: less motion, or progress went down (a reset). Eaten apples come back full size.
      appleScales.current = {};
      doneRef.current = completed;
      setShownDone(completed);
      motion.head = restHead(completed, distances, length);
      motion.length = BASE_LENGTH + completed * GROWTH;
      onSeen(completed);
      return undefined;
    }
    // Tell the page the celebration runs (it can wait with its next step), and when it ends.
    eatingChangeRef.current?.(true);
    const timeline = gsap.timeline({
      onComplete: () => {
        onSeen(completed);
        eatingChangeRef.current?.(false);
      },
    });
    for (let index = from; index < completed; index += 1) {
      const apple = (appleScales.current[index] ??= { value: 1 });
      const at = layout.checkpoints[index];
      timeline
        .call(() => setEating(index))
        // Slide up to the apple; the mouth opens on the way.
        .to(motion, { head: distances[index] - 0.5, duration: 1.1, ease: 'power1.inOut' })
        .to(motion, { mouth: 1, duration: 0.25, ease: 'power2.out' }, '-=0.35')
        // Chomp: the apple shrinks into the mouth, the mouth closes.
        .to(apple, { value: 0, duration: 0.22, ease: 'back.in(2)' })
        .to(motion, { mouth: 0, duration: 0.15 })
        .call(() => {
          burstsRef.current.push({ x: at.x, y: 1.2, z: at.z });
          doneRef.current = index + 1;
          setShownDone(index + 1);
          setEating(null);
        })
        // Grow by one piece with a springy settle, and a happy hop at the same time.
        .to(motion, { length: BASE_LENGTH + (index + 1) * GROWTH, duration: 0.7, ease: 'elastic.out(1, 0.55)' })
        .to(motion, { hop: 1, duration: 0.22, ease: 'power2.out', yoyo: true, repeat: 1 }, '<');
    }
    // Then glide on to wait before the next checkpoint (or past the last one).
    timeline.to(motion, { head: restHead(completed, distances, length), duration: 0.9, ease: 'power1.inOut' });
    // Everything done: confetti all along the path.
    if (completed === total) {
      timeline.call(() => layout.checkpoints.forEach((point, index) => window.setTimeout(() => burstsRef.current.push({ x: point.x, y: 1.5, z: point.z }), index * 90)));
    }
    // Stopped early (the page closed or the data changed): the celebration is over too.
    return () => {
      timeline.kill();
      eatingChangeRef.current?.(false);
    };
  }, [completed, animate, distances, length, layout, onSeen, total]);

  // The first checkpoint not yet shown as done: it gets the waiting apple (unless locked).
  const nextIndex = shownDone < total ? shownDone : null;

  return (
    <>
      {/* Light: soft sky light and a warm sun with shadows. */}
      <hemisphereLight args={['#d6efff', '#8bcf6a', 1.2]} />
      <directionalLight position={[8, 16, 10]} intensity={2} color="#fff3dc" castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-20} shadow-camera-right={20} shadow-camera-top={16} shadow-camera-bottom={-16} />
      <StageCamera size={size} animate={animate} />
      <LabelTracker checkpoints={layout.checkpoints} labelRefs={labelRefs} />
      <PathwayGround size={size} curve={curve} animate={animate} />
      <PathRibbon curve={curve} />
      <PathEnds curve={curve} />
      {checkpoints.map((checkpoint, index) => {
        // The look follows what the snake has reached, not only the data, until it eats the apple.
        let look = checkpoint.status;
        if (index < shownDone) look = 'completed';
        else if (look === 'completed') look = 'current';
        const point = layout.checkpoints[index];
        const tangent = curve.getTangentAt(Math.min(1, distances[index] / length));
        const showApple = look !== 'locked' && (index === eating || (index === nextIndex && look === 'current'));
        return (
          <group key={checkpoint.id}>
            <Checkpoint3D
              position={[point.x, 0, point.z]}
              angle={Math.atan2(tangent.x, tangent.z)}
              status={look}
              accent={checkpoint.accent ?? WORLD_COLORS.grass}
              index={index}
              hoverRef={hoverRef}
              animate={animate}
            />
            {showApple && <Apple3D position={[point.x, 1.25, point.z]} scaleRef={{ current: (appleScales.current[index] ??= { value: 1 }) }} animate={animate} />}
          </group>
        );
      })}
      <SnakeCharacter curve={curve} motionRef={motionRef} radius={0.32} animate={animate} />
      <PathwayConfetti burstsRef={burstsRef} />
    </>
  );
}

/**
 * The pathway canvas. Its background is clear, so the world behind the page shows through.
 * Props: see PathwayWorld, plus layout from buildPathway().
 */
export default function PathwayScene(props) {
  return (
    <Canvas dpr={[1, 1.75]} shadows="percentage" gl={{ alpha: true, antialias: true }} camera={{ position: [0, 14, 14], fov: 34, near: 0.5, far: 200 }}>
      <PathwayWorld {...props} />
    </Canvas>
  );
}
