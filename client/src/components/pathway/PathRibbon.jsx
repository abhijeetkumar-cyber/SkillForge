// useMemo builds the strip once per curve.
import { useMemo } from 'react';
// BufferGeometry and Float32BufferAttribute build a custom mesh; Vector3 is a point.
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
// Cartoon shading and colours.
import { WORLD_COLORS, getToonGradient } from '@/components/world/toon';

// The up direction.
const UP = new Vector3(0, 1, 0);

/** A flat strip that follows the curve, "width" wide, lifted "y" over the grass. */
function makeStrip(curve, width, y) {
  const segments = 320;
  const positions = [];
  const indices = [];
  const point = new Vector3();
  const tangent = new Vector3();
  const side = new Vector3();
  for (let step = 0; step <= segments; step += 1) {
    const u = step / segments;
    curve.getPointAt(u, point);
    curve.getTangentAt(u, tangent);
    // The side direction: across the path, flat on the ground.
    side.crossVectors(tangent, UP).normalize().multiplyScalar(width / 2);
    positions.push(point.x - side.x, y, point.z - side.z, point.x + side.x, y, point.z + side.z);
    // Two triangles join this pair of points to the next pair.
    if (step < segments) {
      const at = step * 2;
      indices.push(at, at + 2, at + 1, at + 1, at + 2, at + 3);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * The sandy path the snake travels: a light sand strip with a darker sand edge under it.
 * curve: the pathway curve.
 */
export default function PathRibbon({ curve }) {
  const strips = useMemo(() => ({ edge: makeStrip(curve, 1.55, 0.015), path: makeStrip(curve, 1.2, 0.03) }), [curve]);
  const gradient = getToonGradient();
  return (
    <group>
      <mesh geometry={strips.edge} receiveShadow>
        <meshToonMaterial color={WORLD_COLORS.sandDark} gradientMap={gradient} />
      </mesh>
      <mesh geometry={strips.path} receiveShadow>
        <meshToonMaterial color={WORLD_COLORS.sand} gradientMap={gradient} />
      </mesh>
    </group>
  );
}
