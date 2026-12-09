// useLayoutEffect sets the tree places before the first frame; useMemo and useRef keep objects.
import { useLayoutEffect, useMemo, useRef } from 'react';
// useFrame runs every frame.
import { useFrame } from '@react-three/fiber';
// Color sets flower colours; Object3D builds instance matrices; Vector3 is a point.
import { Color, Object3D, Vector3 } from 'three';
// Cartoon shading, colours and the seeded random maker.
import { WORLD_COLORS, getToonGradient, seededRandom } from '@/components/world/toon';

/**
 * The floating island under a pathway: an oval of grass over a dirt cone, with round trees
 * and bushes along the rim and flowers in the grass, all kept off the path.
 *
 * size: { width, depth } of the path area. curve: the path (to keep trees off it). animate: sway on or off.
 */
export default function PathwayGround({ size, curve, animate }) {
  // The oval radii: the path area plus a margin of grass.
  const radiusX = size.width / 2 + 2.4;
  const radiusZ = size.depth / 2 + 2.6;
  const gradient = getToonGradient();
  const helper = useMemo(() => new Object3D(), []);
  const trunkRef = useRef(null);
  const crownRef = useRef(null);
  const flowerRef = useRef(null);

  // Trees on the rim and flowers inside, away from the path.
  const layout = useMemo(() => {
    const rand = seededRandom(Math.round(radiusX * 100 + radiusZ));
    // Points along the path, to measure how close a tree would be.
    const pathPoints = Array.from({ length: 90 }, (_, index) => curve.getPointAt(index / 89, new Vector3()));
    const clear = (x, z, gap) => pathPoints.every((point) => Math.hypot(point.x - x, point.z - z) > gap);
    const trees = [];
    const count = Math.round((radiusX + radiusZ) * 1.6);
    for (let index = 0; index < count; index += 1) {
      const angle = (index / count) * Math.PI * 2 + rand() * 0.2;
      // Leave the front edge (toward the camera) mostly open, so the path is easy to see.
      if (Math.sin(angle) > 0.55 && rand() > 0.25) continue;
      const x = Math.cos(angle) * radiusX * (0.84 + rand() * 0.1);
      const z = Math.sin(angle) * radiusZ * (0.84 + rand() * 0.1);
      if (clear(x, z, 1.5)) trees.push({ x, z, size: 0.55 + rand() * 0.45, phase: rand() * 6 });
    }
    const flowers = [];
    for (let attempt = 0; flowers.length < 40 && attempt < 400; attempt += 1) {
      const x = (rand() - 0.5) * radiusX * 1.7;
      const z = (rand() - 0.5) * radiusZ * 1.7;
      if ((x / radiusX) ** 2 + (z / radiusZ) ** 2 < 0.8 && clear(x, z, 1.1)) flowers.push({ x, z, color: WORLD_COLORS.flowers[attempt % 5] });
    }
    return { trees, flowers };
  }, [curve, radiusX, radiusZ]);

  // Trunks and flowers do not move: set them once.
  useLayoutEffect(() => {
    const color = new Color();
    layout.trees.forEach((tree, index) => {
      helper.position.set(tree.x, 0.4 * tree.size, tree.z);
      helper.rotation.set(0, 0, 0);
      helper.scale.setScalar(tree.size);
      helper.updateMatrix();
      trunkRef.current.setMatrixAt(index, helper.matrix);
    });
    trunkRef.current.instanceMatrix.needsUpdate = true;
    layout.flowers.forEach((flower, index) => {
      helper.position.set(flower.x, 0.12, flower.z);
      helper.scale.setScalar(1);
      helper.updateMatrix();
      flowerRef.current.setMatrixAt(index, helper.matrix);
      // Each flower in its own colour.
      flowerRef.current.setColorAt(index, color.set(flower.color));
    });
    flowerRef.current.instanceMatrix.needsUpdate = true;
    if (flowerRef.current.instanceColor) flowerRef.current.instanceColor.needsUpdate = true;
  }, [layout, helper]);

  // The crowns sway a little in the wind.
  useFrame((state) => {
    const crowns = crownRef.current;
    if (!crowns) return;
    const time = state.clock.elapsedTime;
    layout.trees.forEach((tree, index) => {
      const sway = animate ? Math.sin(time * 1.4 + tree.phase) * 0.07 : 0;
      helper.position.set(tree.x, tree.size * 1.35, tree.z);
      helper.rotation.set(sway, 0, sway);
      helper.scale.set(tree.size, tree.size * 0.95, tree.size);
      helper.updateMatrix();
      crowns.setMatrixAt(index, helper.matrix);
    });
    crowns.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      {/* The grass top: a cylinder squashed into an oval. */}
      <mesh position={[0, -0.35, 0]} scale={[radiusX, 1, radiusZ]} receiveShadow>
        <cylinderGeometry args={[1, 0.97, 0.7, 40]} />
        <meshToonMaterial color={WORLD_COLORS.grass} gradientMap={gradient} />
      </mesh>
      <mesh position={[0, -0.82, 0]} scale={[radiusX * 0.98, 1, radiusZ * 0.98]}>
        <cylinderGeometry args={[1, 0.9, 0.35, 40]} />
        <meshToonMaterial color={WORLD_COLORS.grassDark} gradientMap={gradient} />
      </mesh>
      {/* The dirt cone under it, pointing down. */}
      <mesh position={[0, -2.6, 0]} scale={[radiusX * 0.9, 1, radiusZ * 0.9]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[1, 3.6, 24]} />
        <meshToonMaterial color={WORLD_COLORS.dirt} gradientMap={gradient} />
      </mesh>
      {/* Trees: trunks and round crowns, one draw call each. */}
      <instancedMesh ref={trunkRef} args={[undefined, undefined, Math.max(1, layout.trees.length)]} castShadow>
        <cylinderGeometry args={[0.12, 0.17, 0.8, 6]} />
        <meshToonMaterial color={WORLD_COLORS.trunk} gradientMap={gradient} />
      </instancedMesh>
      <instancedMesh ref={crownRef} args={[undefined, undefined, Math.max(1, layout.trees.length)]} castShadow>
        <icosahedronGeometry args={[0.85, 1]} />
        <meshToonMaterial color={WORLD_COLORS.leaf} gradientMap={gradient} flatShading />
      </instancedMesh>
      {/* Flowers. */}
      <instancedMesh ref={flowerRef} args={[undefined, undefined, Math.max(1, layout.flowers.length)]}>
        <sphereGeometry args={[0.13, 8, 6]} />
        <meshToonMaterial gradientMap={gradient} />
      </instancedMesh>
    </group>
  );
}
