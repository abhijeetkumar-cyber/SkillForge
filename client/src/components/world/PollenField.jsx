// useMemo makes the specks once, useRef holds the points.
import { useMemo, useRef } from 'react';
// useFrame runs every frame.
import { useFrame } from '@react-three/fiber';
// AdditiveBlending makes the specks glow softly.
import { AdditiveBlending } from 'three';
// The soft dot texture.
import { getSparkTexture } from '@/components/world/sparkTexture';

// How many specks, and the box they float in round the island (width, height, depth).
const COUNT = 140;
const BOX = [30, 12, 26];

/**
 * Glowing pollen specks that float up round the island on screen.
 * center: the island position. animate: false keeps them still.
 */
export default function PollenField({ center, animate }) {
  const pointsRef = useRef(null);
  const positions = useMemo(() => {
    const values = new Float32Array(COUNT * 3);
    for (let index = 0; index < COUNT; index += 1) {
      values[index * 3] = (Math.random() - 0.5) * BOX[0];
      values[index * 3 + 1] = Math.random() * BOX[1] - 3;
      values[index * 3 + 2] = (Math.random() - 0.5) * BOX[2];
    }
    return values;
  }, []);

  useFrame((state, delta) => {
    const points = pointsRef.current;
    if (!points) return;
    // Follow the island on screen smoothly.
    points.position.lerp({ x: center[0], y: center[1], z: center[2] }, Math.min(1, delta * 1.5));
    if (!animate) return;
    const array = points.geometry.attributes.position.array;
    const time = state.clock.elapsedTime;
    for (let index = 0; index < COUNT; index += 1) {
      // Rise slowly with a small side-to-side drift; start again at the bottom.
      array[index * 3 + 1] += delta * 0.35;
      array[index * 3] += Math.sin(time + index) * delta * 0.15;
      if (array[index * 3 + 1] > BOX[1] - 3) array[index * 3 + 1] = -3;
    }
    points.geometry.attributes.position.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.22} color="#f3dc9a" map={getSparkTexture()} transparent depthWrite={false} blending={AdditiveBlending} />
    </points>
  );
}
