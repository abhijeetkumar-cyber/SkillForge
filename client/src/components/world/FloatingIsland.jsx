// useMemo builds the layout once; useRef holds the meshes that move every frame.
import { useLayoutEffect, useMemo, useRef } from 'react';
// useFrame runs a function on every drawn frame.
import { useFrame } from '@react-three/fiber';
// Color sets per-flower colours; Object3D builds each instance matrix.
import { Color, Object3D } from 'three';
// The landmark buildings.
import IslandLandmark from '@/components/world/IslandLandmark';
// Cartoon shading, colours and the seeded random maker.
import { WORLD_COLORS, getToonGradient, seededRandom } from '@/components/world/toon';

// Where landmarks stand, as fractions of the island radius (x, z). Up to three per island.
const LANDMARK_SLOTS = [
  [-0.38, -0.2],
  [0.4, -0.28],
  [0.05, -0.55],
];

/** Random places in the band between "inner" and "outer" (fractions of the radius), away from "avoid". */
function scatter(rand, count, radius, inner, outer, avoid) {
  const places = [];
  for (let attempt = 0; places.length < count && attempt < count * 40; attempt += 1) {
    const angle = rand() * Math.PI * 2;
    const distance = radius * (inner + rand() * (outer - inner));
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    // Keep away from the landmarks and from each other.
    const free = avoid.every(([ax, az, gap]) => Math.hypot(ax - x, az - z) > gap) && places.every((p) => Math.hypot(p.x - x, p.z - z) > 0.9);
    if (free) places.push({ x, z, size: 0.75 + rand() * 0.5, phase: rand() * Math.PI * 2 });
  }
  return places;
}

/**
 * One floating island: a grass top over a dirt cone, rocks floating under it, round trees,
 * pine trees, flowers and up to three landmarks. Trees sway and the island bobs a little.
 *
 * station: one entry of WORLD_STATIONS. animate: false keeps everything still (less motion).
 * children: extra objects placed on the island (they bob with it).
 */
export default function FloatingIsland({ station, animate, children }) {
  const { position, radius, trees, pines, flowers, props, seed } = station;
  // The island group (bobs), the tree crowns (sway) and the rocks (bob on their own).
  const groupRef = useRef(null);
  const crownRef = useRef(null);
  const rocksRef = useRef(null);
  const gradient = getToonGradient();
  const helper = useMemo(() => new Object3D(), []);

  // Where everything grows. The same seed gives the same island every time.
  const layout = useMemo(() => {
    const rand = seededRandom(seed);
    // The landmark places, kept free of trees.
    const landmarks = props.map((type, index) => ({
      type,
      x: LANDMARK_SLOTS[index][0] * radius,
      z: LANDMARK_SLOTS[index][1] * radius,
    }));
    const avoid = landmarks.map((landmark) => [landmark.x, landmark.z, 2.1]);
    // A clear spot in the middle-front, where the snake mascot and page paths sit.
    avoid.push([0, radius * 0.25, 2.4]);
    const roundTrees = scatter(rand, trees, radius, 0.5, 0.9, avoid);
    const pineTrees = scatter(rand, pines, radius, 0.55, 0.92, [...avoid, ...roundTrees.map((t) => [t.x, t.z, 1.1])]);
    const flowerSpots = scatter(rand, flowers, radius, 0.15, 0.95, avoid.map(([x, z]) => [x, z, 1.4]));
    // Rocks floating under the island.
    const rocks = Array.from({ length: 4 }, (_, index) => ({
      x: Math.cos(index * 1.7 + seed) * radius * 0.7,
      y: -radius * 0.9 - rand() * 1.5,
      z: Math.sin(index * 1.7 + seed) * radius * 0.7,
      size: 0.35 + rand() * 0.4,
      phase: rand() * 6,
    }));
    return { landmarks, roundTrees, pineTrees, flowerSpots, rocks };
  }, [seed, radius, props, trees, pines, flowers]);

  // Set the instance matrices and colours once (trunks, pines, flowers do not move).
  const trunkRef = useRef(null);
  const pineRef = useRef(null);
  const pineTrunkRef = useRef(null);
  const flowerRef = useRef(null);
  useLayoutEffect(() => {
    layout.roundTrees.forEach((tree, index) => {
      helper.position.set(tree.x, 0.45 * tree.size, tree.z);
      helper.rotation.set(0, 0, 0);
      helper.scale.set(tree.size, tree.size, tree.size);
      helper.updateMatrix();
      trunkRef.current.setMatrixAt(index, helper.matrix);
    });
    trunkRef.current.instanceMatrix.needsUpdate = true;
    // Each pine is three cones stacked; instance = pine * 3 + level.
    layout.pineTrees.forEach((pine, index) => {
      helper.position.set(pine.x, 0.3 * pine.size, pine.z);
      helper.rotation.set(0, 0, 0);
      helper.scale.setScalar(pine.size);
      helper.updateMatrix();
      pineTrunkRef.current.setMatrixAt(index, helper.matrix);
      for (let level = 0; level < 3; level += 1) {
        const scale = pine.size * (1 - level * 0.22);
        helper.position.set(pine.x, pine.size * (0.9 + level * 0.62), pine.z);
        helper.scale.set(scale, scale, scale);
        helper.updateMatrix();
        pineRef.current.setMatrixAt(index * 3 + level, helper.matrix);
      }
    });
    pineRef.current.instanceMatrix.needsUpdate = true;
    pineTrunkRef.current.instanceMatrix.needsUpdate = true;
    // Flowers: a little ball each, in one of the flower colours.
    const color = new Color();
    layout.flowerSpots.forEach((flower, index) => {
      helper.position.set(flower.x, 0.14, flower.z);
      helper.scale.setScalar(0.75 + flower.size * 0.3);
      helper.updateMatrix();
      flowerRef.current.setMatrixAt(index, helper.matrix);
      flowerRef.current.setColorAt(index, color.set(WORLD_COLORS.flowers[index % WORLD_COLORS.flowers.length]));
    });
    flowerRef.current.instanceMatrix.needsUpdate = true;
    if (flowerRef.current.instanceColor) flowerRef.current.instanceColor.needsUpdate = true;
  }, [layout, helper]);

  // Every frame: the crowns sway in the wind, the island and its rocks bob.
  useFrame((state) => {
    const time = state.clock.elapsedTime;
    const crowns = crownRef.current;
    if (crowns) {
      layout.roundTrees.forEach((tree, index) => {
        // Two crown balls per tree: a big one and a small one on the side.
        const sway = animate ? Math.sin(time * 1.3 + tree.phase) * 0.06 : 0;
        for (let part = 0; part < 2; part += 1) {
          const scale = tree.size * (part === 0 ? 0.85 : 0.55);
          helper.position.set(tree.x + (part === 0 ? 0 : 0.45 * tree.size), tree.size * (part === 0 ? 1.45 : 1.15), tree.z + (part === 0 ? 0 : 0.2));
          helper.rotation.set(sway, 0, sway * 1.4);
          helper.scale.set(scale, scale * 0.92, scale);
          helper.updateMatrix();
          crowns.setMatrixAt(index * 2 + part, helper.matrix);
        }
      });
      crowns.instanceMatrix.needsUpdate = true;
    }
    if (!animate) return;
    if (groupRef.current) groupRef.current.position.y = position[1] + Math.sin(time * 0.5 + seed) * 0.15;
    if (rocksRef.current) {
      rocksRef.current.children.forEach((rock, index) => {
        rock.position.y = layout.rocks[index].y + Math.sin(time * 0.8 + layout.rocks[index].phase) * 0.25;
      });
    }
  });

  return (
    <group ref={groupRef} position={position}>
      {/* The grass top: a low nine-sided drum, with a darker grass lip under its edge. */}
      <mesh position={[0, -0.35, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[radius, radius * 0.97, 0.7, 9]} />
        <meshToonMaterial color={WORLD_COLORS.grass} gradientMap={gradient} />
      </mesh>
      <mesh position={[0, -0.78, 0]}>
        <cylinderGeometry args={[radius * 0.99, radius * 0.9, 0.3, 9]} />
        <meshToonMaterial color={WORLD_COLORS.grassDark} gradientMap={gradient} />
      </mesh>
      {/* The dirt under the island: a cone pointing down (rotated half a turn). */}
      <mesh position={[0, -0.9 - radius * 0.55, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[radius * 0.92, radius * 1.1, 9]} />
        <meshToonMaterial color={WORLD_COLORS.dirt} gradientMap={gradient} />
      </mesh>
      {/* Rocks floating under the island. */}
      <group ref={rocksRef}>
        {layout.rocks.map((rock) => (
          <mesh key={`${rock.x},${rock.z}`} position={[rock.x, rock.y, rock.z]} scale={rock.size}>
            <dodecahedronGeometry args={[1, 0]} />
            <meshToonMaterial color={WORLD_COLORS.dirtDark} gradientMap={gradient} />
          </mesh>
        ))}
      </group>

      {/* Round trees: trunks, and two crown balls each (one draw call per kind). */}
      <instancedMesh ref={trunkRef} args={[undefined, undefined, Math.max(1, layout.roundTrees.length)]} castShadow>
        <cylinderGeometry args={[0.12, 0.18, 0.9, 6]} />
        <meshToonMaterial color={WORLD_COLORS.trunk} gradientMap={gradient} />
      </instancedMesh>
      <instancedMesh ref={crownRef} args={[undefined, undefined, Math.max(1, layout.roundTrees.length * 2)]} castShadow>
        <icosahedronGeometry args={[0.8, 1]} />
        <meshToonMaterial color={WORLD_COLORS.leaf} gradientMap={gradient} flatShading />
      </instancedMesh>
      {/* Pine trees: a trunk and three stacked cones each. */}
      <instancedMesh ref={pineTrunkRef} args={[undefined, undefined, Math.max(1, layout.pineTrees.length)]}>
        <cylinderGeometry args={[0.1, 0.14, 0.6, 6]} />
        <meshToonMaterial color={WORLD_COLORS.trunk} gradientMap={gradient} />
      </instancedMesh>
      <instancedMesh ref={pineRef} args={[undefined, undefined, Math.max(1, layout.pineTrees.length * 3)]} castShadow>
        <coneGeometry args={[0.62, 0.95, 7]} />
        <meshToonMaterial color={WORLD_COLORS.pine} gradientMap={gradient} flatShading />
      </instancedMesh>
      {/* Flowers: small coloured balls in the grass. */}
      <instancedMesh ref={flowerRef} args={[undefined, undefined, Math.max(1, layout.flowerSpots.length)]}>
        <sphereGeometry args={[0.14, 8, 6]} />
        <meshToonMaterial gradientMap={gradient} />
      </instancedMesh>

      {/* Things that live on this island (the snake mascot), so they bob with it. */}
      {children}
      {/* The landmarks of this island. */}
      {layout.landmarks.map((landmark) => (
        <IslandLandmark key={landmark.type} type={landmark.type} position={[landmark.x, 0, landmark.z]} radius={radius} animate={animate} />
      ))}
    </group>
  );
}
