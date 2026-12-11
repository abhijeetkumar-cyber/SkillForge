// useEffect frees the points on unmount; useMemo makes the particle data once; useRef holds the points.
import { useEffect, useMemo, useRef } from 'react';
// useFrame runs code on every frame.
import { useFrame } from '@react-three/fiber';
// three.js parts for a cloud of glowing points.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color } from 'three';
// The soft dot texture and the seeded random maker.
import { getSparkTexture } from '@/components/world/sparkTexture';
import { seededRandom } from '@/components/world/toon';

// The box of air the motes fill, around the point the camera looks at.
const BOX = { x: 26, y: 6, z: 30 };

/** Wrap a value into the range from -half to +half (so the swarm moves with the camera, endlessly). */
function wrap(value, half) {
  return ((((value + half) % (half * 2)) + half * 2) % (half * 2)) - half;
}

/**
 * Light motes: fine ivory and champagne specks of dust and pollen that float slowly in the warm
 * light and catch it now and then (a soft shimmer, never a blink). They fill a box of air around
 * the point the camera looks at, so there are always a few on screen, wherever the serpent is.
 * One draw call; positions and brightness change each frame on the CPU (cheap for a few hundred),
 * with no new objects made in the loop.
 *
 * count: how many. state: the story numbers (state.fireflies fades them in; state.view is the centre).
 */
export default function FireflySystem({ state, count, animate }) {
  const pointsRef = useRef(null);
  const data = useMemo(() => {
    const random = seededRandom(1234);
    const base = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const tint = [];
    const palette = [new Color('#f2efe6'), new Color('#e8dcc0'), new Color('#c6a875')];
    for (let index = 0; index < count; index += 1) {
      base[index * 3] = (random() - 0.5) * BOX.x * 2;
      base[index * 3 + 1] = random() * BOX.y;
      base[index * 3 + 2] = (random() - 0.5) * BOX.z * 2;
      phase[index] = random() * Math.PI * 2;
      tint.push(palette[Math.floor(random() * palette.length)]);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(count * 3), 3));
    return { base, phase, tint, geometry };
  }, [count]);
  // Free the point buffer when the forest unmounts.
  useEffect(() => () => data.geometry.dispose(), [data]);

  useFrame((frame) => {
    const points = pointsRef.current;
    if (!points) return;
    const time = animate ? frame.clock.elapsedTime : 0;
    const positions = data.geometry.attributes.position.array;
    const colors = data.geometry.attributes.color.array;
    const center = state.view;
    const eye = frame.camera.position;
    // The motes catch more light as the forest gets lit (kept low: they are dust, not lamps).
    const strength = state.fireflies * state.dawn * (0.4 + Math.min(state.ambient, 1.3) * 0.2);
    for (let index = 0; index < count; index += 1) {
      const phase = data.phase[index];
      // A very slow drift, and a slow rise (dust carried up by the warm air).
      const x = data.base[index * 3] + Math.sin(time * 0.12 + phase) * 1.1;
      const y = (data.base[index * 3 + 1] + time * 0.05 + Math.sin(time * 0.2 + phase * 2) * 0.3) % BOX.y;
      const z = data.base[index * 3 + 2] + Math.cos(time * 0.1 + phase) * 1.1;
      const px = center.x + wrap(x - center.x, BOX.x);
      const py = 0.3 + y;
      const pz = center.z + wrap(z - center.z, BOX.z);
      positions[index * 3] = px;
      positions[index * 3 + 1] = py;
      positions[index * 3 + 2] = pz;
      // Motes right in front of the lens would show as big dots: they fade out near the camera.
      const near = Math.min(1, Math.max(0, (Math.hypot(px - eye.x, py - eye.y, pz - eye.z) - 3) / 4));
      // Each mote shimmers slowly as it turns in the light (with additive glow, a darker colour is a dimmer light).
      const blink = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(time * 0.7 + phase * 3)) ** 2;
      const tint = data.tint[index];
      colors[index * 3] = tint.r * blink * strength * near;
      colors[index * 3 + 1] = tint.g * blink * strength * near;
      colors[index * 3 + 2] = tint.b * blink * strength * near;
    }
    data.geometry.attributes.position.needsUpdate = true;
    data.geometry.attributes.color.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} geometry={data.geometry} frustumCulled={false}>
      <pointsMaterial map={getSparkTexture()} size={0.11} vertexColors transparent blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
    </points>
  );
}
