// useEffect frees the points on unmount; useMemo makes the particle data once; useRef holds the points.
import { useEffect, useMemo, useRef } from 'react';
// useFrame runs code on every frame.
import { useFrame } from '@react-three/fiber';
// three.js parts.
import { AdditiveBlending, BufferAttribute, BufferGeometry } from 'three';
// The soft dot texture and the seeded random maker.
import { getSparkTexture } from '@/components/world/sparkTexture';
import { seededRandom } from '@/components/world/toon';

// How many sparks rise at one place.
const COUNT = 40;

/**
 * Step 3 of a reveal: fine glowing motes rise in a slow spiral round a place before its light
 * turns on, and settle to a few drifting sparks after. place.spark (0 to 1) sets how many show.
 */
export default function FeatureReveal({ place, color, seed, animate }) {
  const materialRef = useRef(null);
  const data = useMemo(() => {
    const random = seededRandom(seed);
    const items = Array.from({ length: COUNT }, () => ({ angle: random() * Math.PI * 2, radius: 1 + random() * 3.2, offset: random(), speed: 0.12 + random() * 0.12 }));
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(COUNT * 3), 3));
    return { items, geometry };
  }, [seed]);
  // Free the point buffer when the forest unmounts.
  useEffect(() => () => data.geometry.dispose(), [data]);

  useFrame((frame) => {
    const material = materialRef.current;
    if (!material) return;
    material.opacity = place.spark * 0.7;
    // Nothing to move while no sparks show.
    if (place.spark <= 0.01) return;
    const time = animate ? frame.clock.elapsedTime : 0;
    const positions = data.geometry.attributes.position.array;
    data.items.forEach((item, index) => {
      // Each spark rises from the ground to 5 units up, then starts again at the bottom.
      const rise = (time * item.speed + item.offset) % 1;
      const angle = item.angle + time * 0.5 + rise * 2;
      positions[index * 3] = Math.cos(angle) * item.radius * (1 - rise * 0.3);
      positions[index * 3 + 1] = 0.2 + rise * 5;
      positions[index * 3 + 2] = Math.sin(angle) * item.radius * (1 - rise * 0.3);
    });
    data.geometry.attributes.position.needsUpdate = true;
  });

  return (
    <points geometry={data.geometry} frustumCulled={false}>
      <pointsMaterial ref={materialRef} map={getSparkTexture()} color={color} size={0.14} transparent opacity={0} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
    </points>
  );
}
