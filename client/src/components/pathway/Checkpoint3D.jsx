// useRef holds the parts that move; useFrame animates them.
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
// Cartoon shading and colours.
import { WORLD_COLORS, getToonGradient } from '@/components/world/toon';

/** A toon material (shorter to write below). */
function Toon({ color, ...props }) {
  return <meshToonMaterial color={color} gradientMap={getToonGradient()} {...props} />;
}

/**
 * One checkpoint on the pathway. It looks different for each status:
 *   completed  a raised flag that waves, with a gold star on the pole
 *   current    a glowing hoop that pulses round the stone, and a bouncing arrow above
 *   upcoming   a small wooden marker post
 *   locked     a closed wooden gate with a padlock across the path
 *
 * position: [x, y, z]. angle: the path direction (radians), to turn the gate across it.
 * status: one of the four above. accent: the flag colour. index and hoverRef: the label under
 * the mouse makes its checkpoint grow a little. animate: false keeps it still.
 */
export default function Checkpoint3D({ position, angle, status, accent, index, hoverRef, animate }) {
  const groupRef = useRef(null);
  const flagRef = useRef(null);
  const glowRef = useRef(null);
  const arrowRef = useRef(null);

  useFrame((state, delta) => {
    const time = state.clock.elapsedTime;
    const group = groupRef.current;
    if (group) {
      // Grow a little while its label is hovered or focused.
      const goal = hoverRef?.current === index ? 1.15 : 1;
      group.scale.setScalar(group.scale.x + (goal - group.scale.x) * Math.min(1, delta * 10));
    }
    if (!animate) return;
    if (flagRef.current) flagRef.current.rotation.y = Math.sin(time * 3 + index) * 0.25;
    if (glowRef.current) glowRef.current.scale.setScalar(1 + Math.sin(time * 3) * 0.08);
    if (arrowRef.current) arrowRef.current.position.y = 3.1 + Math.sin(time * 3.2) * 0.18;
  });

  return (
    <group ref={groupRef} position={position}>
      {/* The stone base every checkpoint stands on. */}
      <mesh position={[0, 0.1, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.72, 0.8, 0.22, 12]} />
        <Toon color={status === 'locked' ? WORLD_COLORS.rock : '#e9e2f2'} />
      </mesh>

      {status === 'completed' && (
        <group>
          {/* The pole, the gold star on top and the waving flag. */}
          <mesh position={[0.45, 1.1, 0]} castShadow>
            <cylinderGeometry args={[0.05, 0.05, 2, 6]} />
            <Toon color={WORLD_COLORS.woodDark} />
          </mesh>
          <mesh position={[0.45, 2.18, 0]}>
            <octahedronGeometry args={[0.16, 0]} />
            <Toon color={WORLD_COLORS.sun} />
          </mesh>
          <group ref={flagRef} position={[0.45, 1.75, 0]}>
            <mesh position={[0.38, 0, 0]} castShadow>
              <boxGeometry args={[0.75, 0.48, 0.04]} />
              <Toon color={accent} />
            </mesh>
          </group>
        </group>
      )}

      {status === 'current' && (
        <group>
          {/* The glowing hoop flat round the stone. Its colour shines on its own (no light needed). */}
          <mesh ref={glowRef} position={[0, 0.24, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.95, 0.09, 8, 32]} />
            <meshBasicMaterial color={WORLD_COLORS.sun} toneMapped={false} />
          </mesh>
          {/* The arrow above, pointing down at the checkpoint. */}
          <mesh ref={arrowRef} position={[0, 3.1, 0]} rotation={[Math.PI, 0, 0]} castShadow>
            <coneGeometry args={[0.3, 0.55, 4]} />
            <Toon color={WORLD_COLORS.sun} />
          </mesh>
        </group>
      )}

      {status === 'upcoming' && (
        <group>
          {/* A short post with a blank sign. */}
          <mesh position={[0.4, 0.6, 0]} castShadow>
            <cylinderGeometry args={[0.06, 0.07, 1, 6]} />
            <Toon color={WORLD_COLORS.woodDark} />
          </mesh>
          <mesh position={[0.4, 1.05, 0]} castShadow>
            <boxGeometry args={[0.6, 0.34, 0.06]} />
            <Toon color={WORLD_COLORS.sand} />
          </mesh>
        </group>
      )}

      {status === 'locked' && (
        // The gate stands across the path: turned to face along it.
        <group rotation={[0, angle, 0]}>
          {[-0.8, 0.8].map((side) => (
            <mesh key={side} position={[side, 0.65, 0]} castShadow>
              <boxGeometry args={[0.16, 1.3, 0.16]} />
              <Toon color={WORLD_COLORS.woodDark} />
            </mesh>
          ))}
          {[0.45, 0.9].map((height) => (
            <mesh key={height} position={[0, height, 0]} castShadow>
              <boxGeometry args={[1.6, 0.14, 0.08]} />
              <Toon color={WORLD_COLORS.wood} />
            </mesh>
          ))}
          {/* The padlock: a body and a half-round shackle. */}
          <mesh position={[0, 0.68, 0.1]}>
            <boxGeometry args={[0.3, 0.26, 0.1]} />
            <Toon color={WORLD_COLORS.sun} />
          </mesh>
          <mesh position={[0, 0.82, 0.1]}>
            <torusGeometry args={[0.09, 0.03, 6, 12, Math.PI]} />
            <Toon color={WORLD_COLORS.rock} />
          </mesh>
        </group>
      )}
    </group>
  );
}
