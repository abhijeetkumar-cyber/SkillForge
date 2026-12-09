// useMemo makes the cloud layout once; useRef holds the instanced mesh.
import { useMemo, useRef } from 'react';
// useFrame runs every frame.
import { useFrame } from '@react-three/fiber';
// Object3D builds each puff matrix.
import { Object3D } from 'three';
// Cartoon shading, colours and the seeded random maker.
import { WORLD_COLORS, getToonGradient, seededRandom } from '@/components/world/toon';

// How many clouds, puffs per cloud, and how far the sky reaches left and right.
const CLOUDS = 22;
const PUFFS = 5;
const SPAN = 220;

/**
 * Fluffy cartoon clouds drifting slowly across the sky, and a "sea" of low clouds under
 * the floating islands. All puffs are one instanced mesh (one draw call).
 * animate: false keeps them still.
 */
export default function CloudLayer({ animate }) {
  const meshRef = useRef(null);
  const helper = useMemo(() => new Object3D(), []);
  // Each cloud: a centre, a speed and five puffs placed round it.
  const clouds = useMemo(() => {
    const rand = seededRandom(7);
    return Array.from({ length: CLOUDS }, (_, index) => {
      // A third of the clouds are low, under the islands.
      const low = index % 3 === 0;
      return {
        x: (rand() - 0.5) * SPAN,
        y: low ? -18 - rand() * 6 : 10 + rand() * 16,
        z: -110 + rand() * 170,
        speed: 0.4 + rand() * 0.8,
        size: low ? 3.5 + rand() * 2 : 1.6 + rand() * 1.6,
        puffs: Array.from({ length: PUFFS }, (_, puff) => ({
          dx: (puff - 2) * 1.1 + (rand() - 0.5) * 0.6,
          dy: (rand() - 0.2) * 0.7 + (puff === 2 ? 0.6 : 0),
          dz: (rand() - 0.5) * 1.2,
          scale: puff === 2 ? 1.35 : 0.75 + rand() * 0.45,
        })),
      };
    });
  }, []);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    clouds.forEach((cloud, index) => {
      // Drift right; start again on the left after the right edge.
      if (animate) {
        cloud.x += cloud.speed * delta;
        if (cloud.x > SPAN / 2) cloud.x = -SPAN / 2;
      }
      cloud.puffs.forEach((puff, puffIndex) => {
        helper.position.set(cloud.x + puff.dx * cloud.size, cloud.y + puff.dy * cloud.size, cloud.z + puff.dz * cloud.size);
        helper.scale.set(puff.scale * cloud.size, puff.scale * cloud.size * 0.8, puff.scale * cloud.size);
        helper.updateMatrix();
        mesh.setMatrixAt(index * PUFFS + puffIndex, helper.matrix);
      });
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, CLOUDS * PUFFS]} frustumCulled={false}>
      <icosahedronGeometry args={[1, 2]} />
      <meshToonMaterial color={WORLD_COLORS.cloud} gradientMap={getToonGradient()} />
    </instancedMesh>
  );
}
