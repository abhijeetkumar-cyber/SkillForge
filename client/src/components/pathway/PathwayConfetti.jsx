// useMemo makes the pool once, useRef holds the points.
import { useMemo, useRef } from 'react';
// useFrame runs every frame.
import { useFrame } from '@react-three/fiber';
// Color reads colours into numbers.
import { Color } from 'three';
// The soft dot texture.
import { getSparkTexture } from '@/components/world/sparkTexture';

// The pool size, pieces per burst and how long a piece lives (seconds).
const POOL = 360;
const PER_BURST = 60;
const LIFE = 1.4;
// The confetti colours.
const COLORS = ['#ff7aa2', '#ffd24d', '#7bd444', '#5cc4f0', '#b48cff', '#ff8a3d'];

/**
 * Celebration confetti. Push { x, y, z } into burstsRef.current to throw a burst there.
 * Pieces fly up and fall with gravity below the island. One points object; no new objects while running.
 */
export default function PathwayConfetti({ burstsRef }) {
  const pointsRef = useRef(null);
  const data = useMemo(() => {
    const positions = new Float32Array(POOL * 3).fill(-100);
    return { positions, colors: new Float32Array(POOL * 3), base: new Float32Array(POOL * 3), velocity: new Float32Array(POOL * 3), life: new Float32Array(POOL), next: 0, color: new Color() };
  }, []);

  useFrame((_, delta) => {
    const points = pointsRef.current;
    if (!points) return;
    const step = Math.min(delta, 0.05);
    // New bursts.
    while (burstsRef.current.length) {
      const burst = burstsRef.current.shift();
      for (let count = 0; count < PER_BURST; count += 1) {
        const slot = data.next;
        data.next = (data.next + 1) % POOL;
        const at = slot * 3;
        data.positions.set([burst.x, burst.y, burst.z], at);
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.5 + Math.random() * 3;
        data.velocity.set([Math.cos(angle) * speed, 4 + Math.random() * 4, Math.sin(angle) * speed], at);
        data.color.set(COLORS[count % COLORS.length]);
        data.base.set([data.color.r, data.color.g, data.color.b], at);
        data.life[slot] = LIFE * (0.7 + Math.random() * 0.3);
      }
    }
    // Move and pull down.
    for (let slot = 0; slot < POOL; slot += 1) {
      if (data.life[slot] <= 0) continue;
      const at = slot * 3;
      data.life[slot] -= step;
      if (data.life[slot] <= 0) {
        data.positions[at + 1] = -100;
        continue;
      }
      data.velocity[at + 1] -= 9 * step;
      for (let axis = 0; axis < 3; axis += 1) data.positions[at + axis] += data.velocity[at + axis] * step;
      // Keep the bright colour (points have no per-piece transparency); pieces fall away instead.
      for (let axis = 0; axis < 3; axis += 1) data.colors[at + axis] = data.base[at + axis];
    }
    points.geometry.attributes.position.needsUpdate = true;
    points.geometry.attributes.color.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[data.positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[data.colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.32} map={getSparkTexture()} vertexColors transparent depthWrite={false} />
    </points>
  );
}
