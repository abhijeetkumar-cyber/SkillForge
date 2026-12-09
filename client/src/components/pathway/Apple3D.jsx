// useRef holds the apple group; useFrame animates it.
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
// BackSide draws the ink outline from the inside faces.
import { BackSide } from 'three';
// Cartoon shading and colours.
import { WORLD_COLORS, getToonGradient } from '@/components/world/toon';

/**
 * A shiny cartoon apple floating over a checkpoint: the snake's next meal.
 * It enters from 60% size (never from nothing), then bobs and turns slowly.
 *
 * position: where it floats. scaleRef: a ref to { value } (1 = full size); the pathway
 * shrinks it to 0 when the snake eats it. animate: false keeps it still.
 */
export default function Apple3D({ position, scaleRef, animate }) {
  const groupRef = useRef(null);
  // The entrance: grows from 0.6 to 1 in the first half second.
  const appearRef = useRef(animate ? 0.6 : 1);
  const gradient = getToonGradient();
  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group) return;
    appearRef.current = Math.min(1, appearRef.current + delta * 0.9);
    // An overshoot curve, so the apple pops in with a small bounce.
    const t = appearRef.current;
    const pop = animate ? 1 + Math.sin(Math.min(1, (t - 0.6) / 0.4) * Math.PI) * 0.12 : 1;
    group.scale.setScalar((scaleRef?.current?.value ?? 1) * t * pop);
    if (!animate) return;
    group.position.y = position[1] + Math.sin(state.clock.elapsedTime * 2.2) * 0.12;
    group.rotation.y += delta * 0.8;
  });
  return (
    <group ref={groupRef} position={position}>
      {/* The apple: a red ball a little squashed, and its ink outline. */}
      <mesh scale={[1, 0.9, 1]} castShadow>
        <sphereGeometry args={[0.42, 20, 16]} />
        <meshToonMaterial color={WORLD_COLORS.roof} gradientMap={gradient} />
      </mesh>
      <mesh scale={[1.1, 1, 1.1]}>
        <sphereGeometry args={[0.42, 14, 10]} />
        <meshBasicMaterial color={WORLD_COLORS.ink} side={BackSide} />
      </mesh>
      {/* A white shine spot. */}
      <mesh position={[-0.16, 0.16, 0.3]}>
        <sphereGeometry args={[0.07, 8, 6]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      {/* The stem and a leaf. */}
      <mesh position={[0, 0.45, 0]} rotation={[0, 0, 0.2]}>
        <cylinderGeometry args={[0.035, 0.045, 0.25, 6]} />
        <meshToonMaterial color={WORLD_COLORS.woodDark} gradientMap={gradient} />
      </mesh>
      <mesh position={[0.17, 0.5, 0]} rotation={[0, 0, -0.6]} scale={[1, 0.35, 0.6]}>
        <sphereGeometry args={[0.18, 10, 8]} />
        <meshToonMaterial color={WORLD_COLORS.leaf} gradientMap={gradient} />
      </mesh>
    </group>
  );
}
