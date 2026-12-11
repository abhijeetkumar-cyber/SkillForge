// useEffect frees the path shape on unmount; useLayoutEffect places the lamps before the first frame;
// useMemo makes objects once; useRef holds meshes.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
// useFrame runs a function on every drawn frame.
import { useFrame } from '@react-three/fiber';
// three.js parts for the path ribbon and the lamps.
import { BufferAttribute, BufferGeometry, Color, Object3D, Vector3 } from 'three';
// The serpent's short cameos (it is a side character, not on the path all the time).
import SerpentCameos from '@/components/forest/SerpentCameos';
// The path curve and its distances.
import { getForestPath } from '@/components/forest/forestPath';
// The path colour and the trail shader patch.
import { FOREST_COLORS, makeTrailPatch } from '@/components/forest/forestMaterials';

// The path width (world units) and the gap between two lamps along it.
const PATH_WIDTH = 1.7;
const LAMP_GAP = 2.6;

/**
 * The flat path ribbon. Each vertex knows its distance along the path (aDist) and its side
 * (aEdge), so the trail shader can light the part behind the camera's travel point.
 */
function makePathGeometry(curve, length) {
  const steps = Math.ceil(length * 2);
  const positions = [];
  const distances = [];
  const edges = [];
  const indices = [];
  const point = new Vector3();
  const tangent = new Vector3();
  for (let index = 0; index <= steps; index += 1) {
    const u = index / steps;
    curve.getPointAt(u, point);
    curve.getTangentAt(u, tangent);
    // The side direction on the ground, at right angles to the path.
    const sideX = -tangent.z;
    const sideZ = tangent.x;
    // The edges wobble a little, so the path looks trodden, not drawn with a ruler.
    const wobble = 1 + Math.sin(index * 0.9) * 0.08;
    const half = (PATH_WIDTH / 2) * wobble;
    positions.push(point.x + sideX * half, 0.03, point.z + sideZ * half);
    positions.push(point.x - sideX * half, 0.03, point.z - sideZ * half);
    distances.push(u * length, u * length);
    edges.push(0, 1);
    if (index > 0) {
      const base = (index - 1) * 2;
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('aDist', new BufferAttribute(new Float32Array(distances), 1));
  geometry.setAttribute('aEdge', new BufferAttribute(new Float32Array(edges), 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** The lamps along the path: small stones with a soft champagne light that wake as the camera passes them. */
function makeLamps(curve, length) {
  const lamps = [];
  const point = new Vector3();
  const tangent = new Vector3();
  let side = 1;
  for (let distance = 2; distance < length - 1; distance += LAMP_GAP) {
    curve.getPointAt(distance / length, point);
    curve.getTangentAt(distance / length, tangent);
    const offset = PATH_WIDTH / 2 + 0.35;
    lamps.push({ distance, x: point.x - tangent.z * offset * side, z: point.z + tangent.x * offset * side });
    side *= -1;
  }
  return lamps;
}

/**
 * The path through the forest: the trodden earth (a soft light holds on the part the camera has
 * passed, like progress made), the lamps along it that wake as the camera passes them, and the
 * serpent's short cameos. Nothing here is a game control: it all follows the story numbers.
 */
export default function SnakePath({ state, animate }) {
  const { curve, length } = getForestPath();
  const lampsRef = useRef(null);
  const parts = useMemo(() => {
    const trail = makeTrailPatch();
    return {
      geometry: makePathGeometry(curve, length),
      trail,
      lamps: makeLamps(curve, length),
      off: new Color('#1a201c'),
      on: new Color('#8a7756'),
      warm: new Color('#b3a587'),
      color: new Color(),
    };
  }, [curve, length]);
  // Free the path shape when the forest closes.
  useEffect(() => () => parts.geometry.dispose(), [parts]);
  // How lit each lamp is now (eased toward on or off).
  const lampLightRef = useRef([]);

  // Place the lamps once (they never move).
  useLayoutEffect(() => {
    const mesh = lampsRef.current;
    if (!mesh) return;
    const helper = new Object3D();
    parts.lamps.forEach((lamp, index) => {
      helper.position.set(lamp.x, 0.025, lamp.z);
      helper.scale.set(0.045, 0.025, 0.045);
      helper.updateMatrix();
      mesh.setMatrixAt(index, helper.matrix);
      mesh.setColorAt(index, parts.off);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [parts]);

  useFrame((_frame, delta) => {
    const travel = state.travel ?? 0;
    // The trail light holds behind the camera's travel point; after learning paths it reaches ahead.
    parts.trail.uniforms.uHead.value = travel;
    parts.trail.uniforms.uBoost.value = state.pathBoost;
    const mesh = lampsRef.current;
    if (!mesh) return;
    // The lamps wake a little ahead of the travel point (far ahead after learning paths, all in the finale).
    const reach = travel + 6 + state.pathBoost * 14;
    const ease = 1 - Math.exp(-delta * 4);
    const lampLight = lampLightRef.current;
    parts.lamps.forEach((lamp, index) => {
      const target = lamp.distance < reach || state.finale > 0.4 ? 1 : 0;
      lampLight[index] ??= 0;
      lampLight[index] += (target - lampLight[index]) * (animate ? ease : 1);
      parts.color.copy(parts.off).lerp(index % 3 === 0 ? parts.warm : parts.on, lampLight[index]);
      mesh.setColorAt(index, parts.color);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      {/* The path ribbon, with the trail glow added in its shader. */}
      <mesh geometry={parts.geometry} receiveShadow>
        <meshStandardMaterial
          color={FOREST_COLORS.path}
          roughness={1}
          onBeforeCompile={parts.trail.onBeforeCompile}
          customProgramCacheKey={() => 'forest-trail'}
        />
      </mesh>
      {/* The lamps: one instanced set of small glowing stones. */}
      <instancedMesh ref={lampsRef} args={[undefined, undefined, parts.lamps.length]}>
        <sphereGeometry args={[1, 12, 8]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>
      {/* The serpent: only its short cameos, in and out of the foliage. */}
      <SerpentCameos state={state} animate={animate} />
    </group>
  );
}
