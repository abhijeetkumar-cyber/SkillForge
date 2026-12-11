// useEffect frees GPU memory on unmount; useLayoutEffect places instanced parts before the first frame;
// useMemo makes shapes and materials once; useRef holds the moving parts.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
// useFrame runs code on every frame.
import { useFrame } from '@react-three/fiber';
// three.js parts.
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DoubleSide, MeshBasicMaterial, Object3D, Quaternion, Vector3 } from 'three';
// The seeded random maker.
import { seededRandom } from '@/components/world/toon';

/**
 * The six sculptures of the feature places. Each one stands on a dark stone plinth and is made
 * of dark stone, polished dark metal and thin lines of light. As the place's "lit" number goes
 * from 0 to 1, the sculpture rises out of its plinth and its light lines wake. Motion is slow and
 * small, and only when "animate" is on. Front is +z: FeatureLocation turns each one to face the path.
 *
 * Every sculpture takes { place, color, animate }: place is { lit, spark }, color is the place light.
 */

// The height of the plinth top, where each sculpture stands.
const PLINTH_TOP = 0.44;
// The up direction.
const UP = new Vector3(0, 1, 0);

/** 0 to 1 with a slow start and a slow end. */
function smooth(value) {
  const clamped = Math.min(1, Math.max(0, value));
  return clamped * clamped * (3 - 2 * clamped);
}

/**
 * A light material that follows a place's light: almost dark when the place is dark, the full
 * colour when it is lit. A basic material shows its colour without any light, like a glowing line.
 * dim: how much of the colour shows in the dark.
 */
function useGlowMaterial(place, color, dim = 0.06, options = {}) {
  const material = useMemo(
    () => new MeshBasicMaterial({ color, toneMapped: false, ...options }),
    // Made once per colour: the options never change for one sculpture.
    [color],
  );
  const colors = useMemo(() => ({ on: new Color(color), off: new Color(color).multiplyScalar(dim) }), [color, dim]);
  // Free the material on unmount.
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => {
    material.color.copy(colors.off).lerp(colors.on, place.lit);
  });
  return material;
}

/** Dark honed stone. */
function Stone(props) {
  return <meshStandardMaterial color="#1a201c" roughness={0.62} metalness={0.12} {...props} />;
}

/** Polished dark metal (it shows the warm reflections of the sky). */
function DarkMetal(props) {
  return <meshStandardMaterial color="#121715" roughness={0.24} metalness={0.7} {...props} />;
}

/** Brushed champagne metal, for the small fittings. */
function Champagne(props) {
  return <meshStandardMaterial color="#c6a875" roughness={0.32} metalness={0.85} {...props} />;
}

/** The stepped plinth every sculpture stands on, with a fine light inlay on its front. */
function Plinth({ glow }) {
  return (
    <group>
      <mesh position={[0, 0.12, 0]} castShadow receiveShadow>
        <boxGeometry args={[3, 0.24, 3]} />
        <Stone color="#151a17" />
      </mesh>
      <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.4, 0.2, 2.4]} />
        <Stone />
      </mesh>
      {/* The inlay: a thin line of light along the front of the upper step. */}
      <mesh position={[0, 0.34, 1.205]} material={glow}>
        <boxGeometry args={[1.8, 0.018, 0.01]} />
      </mesh>
    </group>
  );
}

/**
 * The rise: the sculpture comes up out of its plinth as the place lights (0.6 units, slow in and out).
 * Returns a ref for the group that rises.
 */
function useRise(place) {
  const ref = useRef(null);
  useFrame(() => {
    if (!ref.current) return;
    const rise = smooth(place.lit);
    ref.current.position.y = PLINTH_TOP - (1 - rise) * 0.6;
  });
  return ref;
}

/** 1. Course builder: dark stone slabs that float apart into a stack, with light between them and a champagne keystone. */
function Builder({ place, color, animate }) {
  const glow = useGlowMaterial(place, color);
  const seam = useGlowMaterial(place, '#efe6cf', 0.04);
  const riseRef = useRise(place);
  const slabRefs = useRef([]);
  const keyRef = useRef(null);
  const slabs = [0, 1, 2, 3].map((index) => ({ width: 1.8 - index * 0.2, depth: 1.25 - index * 0.12, turn: index * 0.14 - 0.2 }));
  useFrame((frame) => {
    const time = animate ? frame.clock.elapsedTime : 0;
    // The gap between the slabs opens as the place lights: the course takes shape.
    const gap = 0.16 + smooth(place.lit) * 0.34;
    slabRefs.current.forEach((slab, index) => {
      if (!slab) return;
      slab.position.y = 0.12 + index * (0.12 + gap) + Math.sin(time * 0.6 + index * 1.3) * 0.03;
      slab.rotation.y = slabs[index].turn + Math.sin(time * 0.25 + index) * 0.03;
    });
    if (keyRef.current) {
      keyRef.current.position.y = 0.12 + 4 * (0.12 + gap) + 0.25 + Math.sin(time * 0.7) * 0.05;
      keyRef.current.rotation.y = time * 0.3;
    }
  });
  return (
    <group>
      <Plinth glow={glow} />
      <group ref={riseRef}>
        {slabs.map((slab, index) => (
          <group key={index} ref={(node) => (slabRefs.current[index] = node)}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[slab.width, 0.12, slab.depth]} />
              <Stone />
            </mesh>
            {/* The light that leaks from under each slab. */}
            <mesh position={[0, -0.075, 0]} material={seam}>
              <boxGeometry args={[slab.width - 0.12, 0.012, slab.depth - 0.12]} />
            </mesh>
            {/* A fine inlay of light along the front edge of each slab. */}
            <mesh position={[0, 0.02, slab.depth / 2 + 0.004]} material={seam}>
              <boxGeometry args={[slab.width - 0.16, 0.014, 0.008]} />
            </mesh>
          </group>
        ))}
        {/* The keystone: a small champagne octahedron that turns over the stack. */}
        <mesh ref={keyRef} castShadow>
          <octahedronGeometry args={[0.2, 0]} />
          <Champagne />
        </mesh>
      </group>
    </group>
  );
}

/** 2. Resources: an open book on a slender stone lectern, its pages lit, with loose pages drifting up from it. */
function Library({ place, color, animate }) {
  const glow = useGlowMaterial(place, color);
  const pageLight = useGlowMaterial(place, '#efe6cf', 0.05, { side: DoubleSide });
  const riseRef = useRise(place);
  const pagesRef = useRef(null);
  const loose = useMemo(() => {
    const random = seededRandom(31);
    return Array.from({ length: 6 }, (_, index) => ({
      angle: index * 1.05 + random() * 0.4,
      radius: 0.5 + random() * 0.45,
      height: 0.5 + index * 0.32,
      tilt: (random() - 0.5) * 0.8,
    }));
  }, []);
  useFrame((frame) => {
    const group = pagesRef.current;
    if (!group) return;
    const time = animate ? frame.clock.elapsedTime : 0;
    const rise = smooth(place.lit);
    // The loose pages turn slowly round the book and lift a little; they show as the place lights.
    group.rotation.y = time * 0.12;
    group.children.forEach((page, index) => {
      const item = loose[index];
      page.position.y = 2.05 + item.height * rise + Math.sin(time * 0.5 + index) * 0.05;
      page.scale.setScalar(Math.max(0.001, rise));
    });
  });
  return (
    <group>
      <Plinth glow={glow} />
      <group ref={riseRef}>
        {/* The lectern: a slender tapered stone. */}
        <mesh position={[0, 0.7, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.16, 0.3, 1.4, 4, 1]} />
          <Stone />
        </mesh>
        {/* The open book, tipped toward the viewer. */}
        <group position={[0, 1.55, 0.05]} rotation={[0.55, 0, 0]}>
          {[-1, 1].map((side) => (
            <group key={side} rotation={[0, 0, side * -0.16]}>
              {/* The block of pages and its lit top page. */}
              <mesh position={[side * 0.4, 0, 0]} castShadow>
                <boxGeometry args={[0.76, 0.08, 1.02]} />
                <meshStandardMaterial color="#5e5a4f" roughness={0.85} />
              </mesh>
              <mesh position={[side * 0.4, 0.042, 0]} rotation={[-Math.PI / 2, 0, 0]} material={pageLight}>
                <planeGeometry args={[0.72, 0.98]} />
              </mesh>
            </group>
          ))}
          {/* The dark cover under the pages. */}
          <mesh position={[0, -0.06, 0]}>
            <boxGeometry args={[1.66, 0.03, 1.08]} />
            <DarkMetal />
          </mesh>
        </group>
        {/* The loose pages, drifting up in a slow spiral. */}
        <group ref={pagesRef}>
          {loose.map((item, index) => (
            <mesh key={index} position={[Math.cos(item.angle) * item.radius, 2, Math.sin(item.angle) * item.radius]} rotation={[item.tilt, item.angle, item.tilt * 0.5]} material={pageLight}>
              <planeGeometry args={[0.34, 0.44]} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}

/** A flat ribbon along a curve: two rows of corners, its flat side facing sideways from the curve. */
function makeRibbon(curve, width, steps) {
  const positions = [];
  const indices = [];
  const point = new Vector3();
  const tangent = new Vector3();
  const side = new Vector3();
  for (let index = 0; index <= steps; index += 1) {
    const u = index / steps;
    curve.getPointAt(u, point);
    curve.getTangentAt(u, tangent);
    // The ribbon's width lies across the curve and level with the ground.
    side.crossVectors(tangent, UP);
    if (side.lengthSq() < 0.0001) side.set(1, 0, 0);
    side.normalize().multiplyScalar(width / 2);
    positions.push(point.x + side.x, point.y + side.y, point.z + side.z, point.x - side.x, point.y - side.y, point.z - side.z);
    if (index > 0) {
      const base = (index - 1) * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  return geometry;
}

// The nodes along the ribbon of the learning paths sculpture (shares along the curve).
const PATH_NODES = [0, 0.25, 0.5, 0.75, 1];

/** 3. Learning paths: a champagne ribbon that rises in a slow S, drawing itself upward, with a light at each step. */
function PathRibbon({ place, color, animate }) {
  const glow = useGlowMaterial(place, color);
  const ribbonLight = useGlowMaterial(place, '#c6a875', 0.05, { side: DoubleSide });
  const nodeLight = useGlowMaterial(place, '#f2efe6', 0.08);
  const riseRef = useRise(place);
  const spinRef = useRef(null);
  const nodeRefs = useRef([]);
  const shape = useMemo(() => {
    const curve = new CatmullRomCurve3([
      new Vector3(-0.6, 0.1, 0.35),
      new Vector3(0.5, 0.8, -0.15),
      new Vector3(-0.45, 1.6, 0.1),
      new Vector3(0.42, 2.4, -0.1),
      new Vector3(0, 3.1, 0.05),
    ]);
    const geometry = makeRibbon(curve, 0.18, 160);
    return { curve, geometry, total: geometry.index.count, nodes: PATH_NODES.map((share) => curve.getPointAt(share)) };
  }, []);
  // Free the ribbon on unmount.
  useEffect(() => () => shape.geometry.dispose(), [shape]);
  useFrame((frame) => {
    const time = animate ? frame.clock.elapsedTime : 0;
    // The ribbon draws itself from the bottom up as the place lights (whole triangles only).
    const drawn = smooth(place.lit * 1.1);
    shape.geometry.setDrawRange(0, Math.floor((shape.total * drawn) / 6) * 6);
    // Each node lights when the ribbon reaches it.
    nodeRefs.current.forEach((node, index) => {
      if (node) node.scale.setScalar(Math.max(0.001, smooth((drawn - PATH_NODES[index] + 0.04) / 0.12)));
    });
    if (spinRef.current) spinRef.current.rotation.y = Math.sin(time * 0.2) * 0.25;
  });
  return (
    <group>
      <Plinth glow={glow} />
      <group ref={riseRef}>
        <group ref={spinRef}>
          <mesh geometry={shape.geometry} material={ribbonLight} />
          {shape.nodes.map((point, index) => (
            <mesh key={index} ref={(node) => (nodeRefs.current[index] = node)} position={point} material={nodeLight}>
              <sphereGeometry args={[index === PATH_NODES.length - 1 ? 0.1 : 0.06, 16, 12]} />
            </mesh>
          ))}
        </group>
        {/* A small polished base where the ribbon starts. */}
        <mesh position={[-0.6, 0.06, 0.35]} castShadow>
          <cylinderGeometry args={[0.16, 0.2, 0.12, 24]} />
          <DarkMetal />
        </mesh>
      </group>
    </group>
  );
}

// The light arcs of the assessments sculpture: radius, how much of a circle, turning speed.
const ARCS = [
  { radius: 0.98, arc: Math.PI * 1.6, speed: 0.12 },
  { radius: 0.8, arc: Math.PI * 1.25, speed: -0.18 },
  { radius: 0.62, arc: Math.PI * 1.8, speed: 0.08 },
];

/** 4. Assessments: a polished dark disc on a post, with three slow concentric arcs of light round a check mark. */
function Assessment({ place, color, animate }) {
  const glow = useGlowMaterial(place, color);
  const arcLight = useGlowMaterial(place, '#e8dcc0', 0.05);
  const markLight = useGlowMaterial(place, '#f2efe6', 0.06);
  const riseRef = useRise(place);
  const arcRefs = useRef([]);
  useFrame((frame) => {
    const time = animate ? frame.clock.elapsedTime : 0;
    // Each arc turns slowly, some one way, some the other; they open to their full turn as the place lights.
    arcRefs.current.forEach((arc, index) => {
      if (arc) arc.rotation.z = index * 1.9 + time * ARCS[index].speed - (1 - smooth(place.lit)) * 1.2;
    });
  });
  return (
    <group>
      <Plinth glow={glow} />
      <group ref={riseRef}>
        {/* The slender post. */}
        <mesh position={[0, 0.6, 0]} castShadow>
          <cylinderGeometry args={[0.07, 0.12, 1.2, 16]} />
          <Stone />
        </mesh>
        <group position={[0, 2.25, 0]}>
          {/* The dark disc behind the light. */}
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.06]} castShadow>
            <cylinderGeometry args={[1.12, 1.12, 0.07, 64]} />
            <DarkMetal />
          </mesh>
          {/* The arcs. */}
          {ARCS.map((item, index) => (
            <mesh key={index} ref={(node) => (arcRefs.current[index] = node)} material={arcLight}>
              <torusGeometry args={[item.radius, 0.014, 8, 96, item.arc]} />
            </mesh>
          ))}
          {/* The check mark: a short stroke and a long stroke. */}
          <mesh position={[-0.15, -0.09, 0.02]} rotation={[0, 0, -0.8]} material={markLight}>
            <boxGeometry args={[0.24, 0.045, 0.02]} />
          </mesh>
          <mesh position={[0.07, 0.03, 0.02]} rotation={[0, 0, 0.85]} material={markLight}>
            <boxGeometry args={[0.46, 0.045, 0.02]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/** 5. Supervision and reports: a hub and its people, nodes of light joined by fine lines, turning slowly on a dark rod. */
function Constellation({ place, color, animate }) {
  const glow = useGlowMaterial(place, color);
  const lineLight = useGlowMaterial(place, '#c6a875', 0.04);
  const nodeLight = useGlowMaterial(place, '#f2efe6', 0.08);
  const riseRef = useRise(place);
  const spinRef = useRef(null);
  const linesRef = useRef(null);
  const nodesRef = useRef(null);
  const net = useMemo(() => {
    const random = seededRandom(57);
    // The hub, and eight nodes round it on a loose ball.
    const nodes = [new Vector3(0, 0, 0)];
    for (let index = 0; index < 8; index += 1) {
      const angle = (index / 8) * Math.PI * 2 + random() * 0.4;
      const height = (random() - 0.5) * 1.6;
      const radius = 1.1 + random() * 0.5;
      nodes.push(new Vector3(Math.cos(angle) * radius, height, Math.sin(angle) * radius));
    }
    // Lines: the hub to every node, and each node to the next one round.
    const lines = [];
    for (let index = 1; index < nodes.length; index += 1) {
      lines.push([0, index]);
      if (index % 2 === 1) lines.push([index, (index % 8) + 1]);
    }
    return { nodes, lines };
  }, []);
  // Place the lines and the nodes once.
  useLayoutEffect(() => {
    const helper = new Object3D();
    const direction = new Vector3();
    const turn = new Quaternion();
    const lines = linesRef.current;
    const nodes = nodesRef.current;
    if (!lines || !nodes) return;
    net.lines.forEach(([from, to], index) => {
      const a = net.nodes[from];
      const b = net.nodes[to];
      direction.subVectors(b, a);
      // A thin cylinder from a to b: its middle between them, its length the distance, turned to point at b.
      helper.position.copy(a).add(b).multiplyScalar(0.5);
      turn.setFromUnitVectors(UP, direction.clone().normalize());
      helper.quaternion.copy(turn);
      helper.scale.set(1, direction.length(), 1);
      helper.updateMatrix();
      lines.setMatrixAt(index, helper.matrix);
    });
    lines.instanceMatrix.needsUpdate = true;
    lines.computeBoundingSphere();
    helper.quaternion.identity();
    net.nodes.forEach((node, index) => {
      helper.position.copy(node);
      helper.scale.setScalar(index === 0 ? 0.15 : 0.085);
      helper.updateMatrix();
      nodes.setMatrixAt(index, helper.matrix);
    });
    nodes.instanceMatrix.needsUpdate = true;
    nodes.computeBoundingSphere();
  }, [net]);
  useFrame((frame) => {
    const time = animate ? frame.clock.elapsedTime : 0;
    const spin = spinRef.current;
    if (!spin) return;
    // The network turns slowly and opens out from a tight knot as the place lights.
    spin.rotation.y = time * 0.1;
    spin.scale.setScalar(0.35 + smooth(place.lit) * 0.65);
  });
  return (
    <group>
      <Plinth glow={glow} />
      <group ref={riseRef}>
        {/* The dark rod that holds the hub. */}
        <mesh position={[0, 1.05, 0]} castShadow>
          <cylinderGeometry args={[0.035, 0.07, 2.1, 12]} />
          <DarkMetal />
        </mesh>
        <group ref={spinRef} position={[0, 2.55, 0]}>
          <instancedMesh ref={linesRef} args={[undefined, lineLight, net.lines.length]}>
            <cylinderGeometry args={[0.01, 0.01, 1, 6]} />
          </instancedMesh>
          <instancedMesh ref={nodesRef} args={[undefined, nodeLight, net.nodes.length]}>
            <sphereGeometry args={[1, 16, 12]} />
          </instancedMesh>
        </group>
      </group>
    </group>
  );
}

// The obelisk: its height, and the half widths of its square base and top.
const OBELISK = { height: 3.4, base: 0.42, top: 0.27 };

/** 6. Administration: a slender dark obelisk with a seam of light that rises up its face, and a champagne cap. */
function Obelisk({ place, color }) {
  const glow = useGlowMaterial(place, color);
  const seamLight = useGlowMaterial(place, '#efe6cf', 0.05);
  const riseRef = useRise(place);
  const seamRef = useRef(null);
  // A square cylinder (4 sides) turned 45 degrees has flat faces; these are the face distances.
  const baseFace = OBELISK.base * Math.SQRT1_2;
  const topFace = OBELISK.top * Math.SQRT1_2;
  // The face leans in toward the top, so the seam leans with it.
  const lean = Math.atan((baseFace - topFace) / OBELISK.height);
  useFrame(() => {
    // The seam of light grows up the face as the place lights.
    if (seamRef.current) seamRef.current.scale.y = Math.max(0.001, smooth(place.lit * 1.05));
  });
  return (
    <group>
      <Plinth glow={glow} />
      <group ref={riseRef}>
        <mesh position={[0, OBELISK.height / 2, 0]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[OBELISK.top, OBELISK.base, OBELISK.height, 4, 1]} />
          <Stone color="#171c19" roughness={0.42} metalness={0.2} flatShading />
        </mesh>
        {/* The champagne cap. */}
        <mesh position={[0, OBELISK.height + 0.15, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <coneGeometry args={[OBELISK.top, 0.3, 4]} />
          <Champagne flatShading />
        </mesh>
        {/* The seam on the front face: it grows from its foot. */}
        <group position={[0, 0.15, baseFace + 0.004]} rotation={[-lean, 0, 0]}>
          <group ref={seamRef}>
            <mesh position={[0, (OBELISK.height - 0.4) / 2, 0]} material={seamLight}>
              <boxGeometry args={[0.03, OBELISK.height - 0.4, 0.008]} />
            </mesh>
          </group>
        </group>
        {/* A thin champagne band round the foot. */}
        <mesh position={[0, 0.2, 0]} rotation={[0, Math.PI / 4, 0]}>
          <cylinderGeometry args={[OBELISK.base * 0.985 + 0.012, OBELISK.base + 0.012, 0.05, 4, 1]} />
          <Champagne flatShading />
        </mesh>
      </group>
    </group>
  );
}

/** The sculpture of each place kind (the "kind" in forestStory.js). */
export const SET_PIECES = {
  builder: Builder,
  library: Library,
  path: PathRibbon,
  assessment: Assessment,
  constellation: Constellation,
  obelisk: Obelisk,
};
