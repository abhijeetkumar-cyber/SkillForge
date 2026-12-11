// useEffect frees GPU memory on unmount; useLayoutEffect fills the instanced meshes before the first frame;
// useMemo makes objects once; useRef holds meshes.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
// useFrame runs code on every drawn frame.
import { useFrame } from '@react-three/fiber';
// three.js geometries, materials and helpers.
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  IcosahedronGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
// Joins the corners that shapes repeat at their seams, so a bent shape keeps smooth shading.
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
// The seeded random maker.
import { seededRandom } from '@/components/world/toon';
// The soft dot texture.
import { getSparkTexture } from '@/components/world/sparkTexture';
// Forest colours, wind, the sky values and code-drawn textures.
import { FOREST_COLORS, addWind, getShaftTexture, getWaterTexture, skyUniforms, windUniforms } from '@/components/forest/forestMaterials';
// Where everything grows, and the stream line.
import { STREAM_START_X, getForestLayout, streamZ } from '@/components/forest/forestLayout';
// The big tree and the bridge.
import { BRIDGE_POINT, HERO_TREE } from '@/components/forest/forestStory';
// The path curve (for the bridge direction).
import { getForestPath } from '@/components/forest/forestPath';

/**
 * One instanced mesh: many copies of one shape in one draw call (cheap for the graphics card).
 * items: [{ position, rotation, scale, color }].
 */
function InstancedSet({ geometry, material, items, castShadow = false, receiveShadow = false }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const helper = new Object3D();
    const color = new Color();
    items.forEach((item, index) => {
      helper.position.set(...item.position);
      helper.rotation.set(...(item.rotation ?? [0, 0, 0]));
      helper.scale.set(...item.scale);
      helper.updateMatrix();
      mesh.setMatrixAt(index, helper.matrix);
      if (item.color) mesh.setColorAt(index, color.set(item.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // The bounds of all copies, so three.js skips the set when it is off screen.
    mesh.computeBoundingSphere();
  }, [items]);
  if (items.length === 0) return null;
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} castShadow={castShadow} receiveShadow={receiveShadow} />;
}

/**
 * One tier of a conifer: a cone whose lower edge is ragged (the points alternate in and out and
 * hang down a little), so the tiers read as needle skirts, not as smooth party hats.
 */
function makeConiferTier() {
  const segments = 14;
  const geometry = new ConeGeometry(1, 1, segments, 2);
  const position = geometry.attributes.position;
  for (let index = 0; index < position.count; index += 1) {
    const y = position.getY(index);
    // Only the bottom edge moves (the cone runs from y -0.5 to 0.5).
    if (y > -0.49) continue;
    const x = position.getX(index);
    const z = position.getZ(index);
    // The corner number round the edge, the same for the two copies at the seam.
    const corner = Math.round(((Math.atan2(z, x) + Math.PI * 2) % (Math.PI * 2)) / ((Math.PI * 2) / segments)) % segments;
    const out = corner % 2 === 0 ? 1.06 : 0.82;
    position.setXYZ(index, x * out, y - (corner % 2 === 0 ? 0.08 : 0), z * out);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A lumpy leafy crown: a round shape pushed in and out by a few waves, with smooth shading. */
function makeCanopy() {
  // Join the seam corners first, so every corner moves once and the shading stays smooth.
  const geometry = mergeVertices(new IcosahedronGeometry(1, 2));
  const position = geometry.attributes.position;
  const point = new Vector3();
  for (let index = 0; index < position.count; index += 1) {
    point.fromBufferAttribute(position, index);
    // Three crossing waves make soft clumps of leaves.
    const lump = 1 + Math.sin(point.x * 4.1 + 1.3) * 0.07 + Math.sin(point.y * 5.3) * 0.06 + Math.sin(point.z * 4.7 + 0.4) * 0.07;
    point.multiplyScalar(lump);
    // The underside is flatter, like a real crown.
    if (point.y < 0) point.y *= 0.72;
    position.setXYZ(index, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** The shapes and materials every set below shares (made once per scene, freed on unmount). */
function useForestKit() {
  const kit = useMemo(() => {
    // The materials are white: each copy's colour comes from its instance colour.
    const standard = (options = {}) => new MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, metalness: 0, ...options });
    const foliage = standard({ roughness: 0.86 });
    foliage.onBeforeCompile = addWind(0.05);
    foliage.customProgramCacheKey = () => 'forest-wind-foliage';
    const grass = standard({ roughness: 0.9 });
    grass.onBeforeCompile = addWind(0.35);
    grass.customProgramCacheKey = () => 'forest-wind-grass';
    return {
      tier: makeConiferTier(),
      canopy: makeCanopy(),
      grassCone: new ConeGeometry(1, 1, 4),
      cylinder: new CylinderGeometry(1, 1, 1, 8),
      sphere: new SphereGeometry(1, 6, 4),
      cap: new SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      rock: new DodecahedronGeometry(1, 1),
      disc: new CircleGeometry(1, 16),
      foliage,
      grass,
      plain: standard(),
      stone: standard({ roughness: 0.78 }),
      // The faint glow of the mushroom caps: a basic material shows its colour without light.
      glow: new MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
    };
  }, []);
  // Free the shapes and materials when the forest unmounts.
  useEffect(
    () => () => {
      Object.values(kit).forEach((part) => part.dispose?.());
    },
    [kit],
  );
  return kit;
}

/** The trees: slender conifers (four ragged tiers) and broad trees (a lumpy crown), each with a trunk. */
function Trees({ layout, kit }) {
  const sets = useMemo(() => {
    const trunks = [];
    const tiers = [[], [], [], []];
    const crowns = [];
    layout.pines.forEach(({ x, z, size, turn, color }) => {
      trunks.push({ position: [x, 0.9 * size, z], scale: [0.16 * size, 1.8 * size, 0.16 * size], color: FOREST_COLORS.trunk });
      // Four tiers, wide at the bottom, narrow at the top: a tall, slim silhouette.
      [[1.3, 1.9, 1.7], [1.05, 1.7, 2.6], [0.8, 1.5, 3.4], [0.52, 1.3, 4.15]].forEach(([radius, height, y], tier) => {
        tiers[tier].push({ position: [x, y * size, z], rotation: [0, turn + tier * 0.7, 0], scale: [radius * size, height * size, radius * size], color });
      });
    });
    layout.round.forEach(({ x, z, size, turn, color }) => {
      trunks.push({ position: [x, 1.4 * size, z], scale: [0.18 * size, 2.8 * size, 0.18 * size], color: FOREST_COLORS.trunk });
      // The crown: one main mass and two smaller clumps to its sides, so no two trees share a round outline.
      crowns.push({ position: [x, 3.4 * size, z], rotation: [0, turn, 0], scale: [1.6 * size, 1.25 * size, 1.6 * size], color });
      const sideX = Math.cos(turn) * size;
      const sideZ = Math.sin(turn) * size;
      crowns.push({ position: [x + sideX * 1.15, 2.9 * size, z + sideZ * 1.15], rotation: [0, turn + 1, 0], scale: [1.05 * size, 0.85 * size, 1.05 * size], color });
      crowns.push({ position: [x - sideX * 0.9, 4.2 * size, z - sideZ * 0.9], rotation: [0, turn + 2, 0], scale: [0.95 * size, 0.8 * size, 0.95 * size], color });
    });
    return { trunks, tiers, crowns };
  }, [layout]);
  return (
    <group>
      <InstancedSet geometry={kit.cylinder} material={kit.plain} items={sets.trunks} castShadow />
      {sets.tiers.map((items, tier) => (
        <InstancedSet key={tier} geometry={kit.tier} material={kit.foliage} items={items} castShadow receiveShadow />
      ))}
      <InstancedSet geometry={kit.canopy} material={kit.foliage} items={sets.crowns} castShadow receiveShadow />
    </group>
  );
}

/** Small pale mushrooms: an ivory stem and a cap with a faint warm glow, low on the forest floor. */
function Mushrooms({ layout, kit }) {
  const sets = useMemo(() => {
    const stems = [];
    const caps = [];
    layout.mushrooms.forEach(({ x, z, size, color }) => {
      stems.push({ position: [x, 0.08 * size, z], scale: [0.035 * size, 0.16 * size, 0.035 * size], color: '#8f8a7a' });
      caps.push({ position: [x, 0.15 * size, z], scale: [0.12 * size, 0.08 * size, 0.12 * size], color });
    });
    return { stems, caps };
  }, [layout]);
  return (
    <group>
      <InstancedSet geometry={kit.cylinder} material={kit.plain} items={sets.stems} />
      <InstancedSet geometry={kit.cap} material={kit.glow} items={sets.caps} />
    </group>
  );
}

/** The big old tree at the start: the serpent hides behind its trunk before the intro. */
function HeroTree({ kit }) {
  const [x, z] = HERO_TREE;
  return (
    <group position={[x, 0, z]}>
      {/* The thick trunk and two roots. */}
      <mesh position={[0, 3, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.42, 0.7, 6, 12]} />
        <meshStandardMaterial color="#211a15" roughness={0.95} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.7, 0.22, 0.2]} rotation={[0, 0, side * -1.05]} castShadow>
          <cylinderGeometry args={[0.14, 0.32, 1.3, 8]} />
          <meshStandardMaterial color="#211a15" roughness={0.95} />
        </mesh>
      ))}
      {/* The crown: three big lumpy masses of dark leaves. */}
      {[
        [0, 7, 0, 3],
        [-1.6, 6.2, 0.6, 2.2],
        [1.5, 6.4, -0.4, 2.3],
      ].map(([cx, cy, cz, size]) => (
        <mesh key={`${cx}-${cy}`} geometry={kit.canopy} position={[cx, cy, cz]} scale={[size, size * 0.85, size]} rotation={[0, cx, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={FOREST_COLORS.pineDark} roughness={0.88} />
        </mesh>
      ))}
    </group>
  );
}

/** A flat strip along a line of points: used for the stream. Each vertex gets a uv for the texture. */
function makeStrip(points, width) {
  const positions = [];
  const uvs = [];
  const indices = [];
  let along = 0;
  points.forEach((point, index) => {
    const next = points[Math.min(index + 1, points.length - 1)];
    const previous = points[Math.max(index - 1, 0)];
    // The side direction is at right angles to the line.
    const dx = next.x - previous.x;
    const dz = next.z - previous.z;
    const size = Math.hypot(dx, dz) || 1;
    const sideX = -dz / size;
    const sideZ = dx / size;
    if (index > 0) along += point.distanceTo(points[index - 1]);
    positions.push(point.x + sideX * width / 2, point.y, point.z + sideZ * width / 2);
    positions.push(point.x - sideX * width / 2, point.y, point.z - sideZ * width / 2);
    uvs.push(0, along / 6, 1, along / 6);
    if (index > 0) {
      const base = (index - 1) * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** The stream (dark still water with faint glints), the old bridge over it, and the waterfall on its cliff. */
function Water({ animate }) {
  const foamRef = useRef(null);
  const parts = useMemo(() => {
    // The stream line, from the waterfall to the far right of the forest.
    const points = [];
    for (let x = STREAM_START_X; x <= 44; x += 1) points.push(new Vector3(x, 0.05, streamZ(x)));
    const streamTexture = getWaterTexture().clone();
    streamTexture.repeat.set(1, 1);
    streamTexture.needsUpdate = true;
    const fallTexture = getWaterTexture().clone();
    fallTexture.repeat.set(1, 2);
    fallTexture.needsUpdate = true;
    // The bridge turns to follow the path where it crosses the stream.
    const { curve, samples, length } = getForestPath();
    let bridgeU = 0;
    let bestGap = Infinity;
    samples.forEach(({ point, distance }) => {
      const gap = (point.x - BRIDGE_POINT[0]) ** 2 + (point.z - BRIDGE_POINT[1]) ** 2;
      if (gap < bestGap) {
        bestGap = gap;
        bridgeU = distance / length;
      }
    });
    const tangent = curve.getTangentAt(bridgeU);
    return {
      strip: makeStrip(points, 2.6),
      streamTexture,
      fallTexture,
      bridgeTurn: Math.atan2(tangent.x, tangent.z),
    };
  }, []);
  // Free the strip and the two texture copies on unmount.
  useEffect(
    () => () => {
      parts.strip.dispose();
      parts.streamTexture.dispose();
      parts.fallTexture.dispose();
    },
    [parts],
  );

  useFrame((_, delta) => {
    if (!animate) return;
    // The water flows: the glints slide along the stream and down the waterfall.
    parts.streamTexture.offset.y -= delta * 0.12;
    parts.fallTexture.offset.y += delta * 0.7;
    // The foam at the foot of the waterfall moves a little.
    if (foamRef.current) {
      const time = windUniforms.uWindTime.value;
      foamRef.current.children.forEach((foam, index) => {
        foam.position.y = 0.12 + Math.abs(Math.sin(time * 2.4 + index * 1.7)) * 0.12;
      });
    }
  });

  return (
    <group>
      {/* The stream: dark, smooth water. Only the glints and the reflected sky add light. */}
      <mesh geometry={parts.strip} receiveShadow>
        <meshStandardMaterial
          color="#0a1311"
          roughness={0.14}
          metalness={0.3}
          emissive="#c6a875"
          emissiveMap={parts.streamTexture}
          emissiveIntensity={0.45}
          transparent
          opacity={0.94}
        />
      </mesh>
      {/* The bridge: weathered planks on two logs, with two thin rails. */}
      <group position={[BRIDGE_POINT[0], 0, BRIDGE_POINT[1]]} rotation={[0, parts.bridgeTurn, 0]}>
        <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.2, 0.14, 4]} />
          <meshStandardMaterial color="#2a221c" roughness={0.9} />
        </mesh>
        {[-1, 1].map((side) => (
          <group key={side}>
            <mesh position={[side * 1.05, 0.72, 0]} castShadow>
              <boxGeometry args={[0.07, 0.07, 4]} />
              <meshStandardMaterial color="#1e1813" roughness={0.9} />
            </mesh>
            {[-1.8, 0, 1.8].map((post) => (
              <mesh key={post} position={[side * 1.05, 0.52, post]}>
                <boxGeometry args={[0.09, 0.46, 0.09]} />
                <meshStandardMaterial color="#1e1813" roughness={0.9} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      {/* The cliff: big dark rocks piled up behind the waterfall. */}
      <group position={[-29, 0, -47.5]}>
        {[
          [0, 3, 0, 4.2],
          [-1.5, 6.5, -1, 3.4],
          [1.2, 7.8, 1.6, 2.6],
          [-0.5, 2.5, 3.2, 3],
          [-0.8, 2.2, -3.4, 3.2],
          [0.6, 9.4, -0.4, 2],
        ].map(([x, y, z, size]) => (
          <mesh key={`${x}-${y}`} position={[x, y, z]} rotation={[x, y, z]} castShadow receiveShadow>
            <dodecahedronGeometry args={[size, 1]} />
            <meshStandardMaterial color="#232a26" roughness={0.82} flatShading />
          </mesh>
        ))}
      </group>
      {/* The waterfall: a thin sheet of falling water with moving glints. */}
      <mesh position={[-25.4, 4.6, streamZ(-25.4)]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[2.6, 9.2]} />
        <meshStandardMaterial
          color="#14201d"
          roughness={0.2}
          emissive="#e8dcc0"
          emissiveMap={parts.fallTexture}
          emissiveIntensity={0.7}
          transparent
          opacity={0.85}
          side={DoubleSide}
        />
      </mesh>
      {/* Pale foam at its foot. */}
      <group ref={foamRef} position={[-24.6, 0, streamZ(-24.6)]}>
        {[-0.9, -0.3, 0.3, 0.9, 0, -0.6, 0.6].map((offset, index) => (
          <mesh key={index} position={[index % 2 ? 0.4 : 0, 0.15, offset]} scale={0.18 + (index % 3) * 0.05}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshStandardMaterial color="#8d918a" roughness={1} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// The sky dome shader: a dark gradient from overhead to the horizon, and a warm haze round the low sun.
const SKY_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uSunColor;
  uniform vec3 uSunDirection;
  uniform float uSunStrength;
  varying vec3 vWorld;
  void main() {
    vec3 direction = normalize(vWorld - cameraPosition);
    float height = direction.y;
    // Horizon colour below and at the horizon, the top colour high overhead.
    vec3 color = mix(uHorizon, uTop, smoothstep(0.0, 0.6, height));
    // A thin warm band of light along the horizon.
    color += uSunColor * exp(-abs(height) * 10.0) * 0.18 * uSunStrength;
    // The haze round the sun: a wide soft glow and a smaller bright one.
    float toward = max(dot(direction, uSunDirection), 0.0);
    color += uSunColor * (pow(toward, 6.0) * 0.35 + pow(toward, 48.0) * 0.6) * uSunStrength;
    // A little noise breaks the colour steps of a smooth gradient.
    color += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The sky: a dusk dome over the canopy, coloured by the lighting (no moon, no stars, no cartoon clouds). */
function Sky() {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: skyUniforms,
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        side: BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  );
  // Free the shader on unmount.
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh material={material} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[450, 32, 16]} />
    </mesh>
  );
}

/** Warm sun shafts slanting through the trees, pools of sunlight on the floor, and slow low mist. */
function Atmosphere({ state, animate, quality }) {
  const shaftsRef = useRef(null);
  const poolsRef = useRef(null);
  const fogRef = useRef(null);
  const items = useMemo(() => {
    const random = seededRandom(909);
    const shaftCount = quality === 'low' ? 9 : 14;
    const shafts = Array.from({ length: shaftCount }, (_, index) => {
      const tilt = 0.26 + random() * 0.1;
      const x = (index % 2 ? 1 : -1) * (3 + random() * 12);
      return {
        x,
        z: 4 - index * (118 / shaftCount) - random() * 5,
        tilt,
        width: 2.4 + random() * 4.2,
        // Where the beam meets the ground (the beam leans, so its foot is to the right of its middle).
        footX: x + Math.sin(tilt) * 11,
        phase: random() * 6,
      };
    });
    const fogCount = quality === 'low' ? 16 : 30;
    const fog = Array.from({ length: fogCount }, () => {
      const size = 14 + random() * 12;
      return {
        x: -14 + random() * 28,
        // The card's soft lower edge rests on the floor: a card that went into the ground would
        // show a hard straight line where the ground cuts it.
        y: size * 0.15 + random() * 0.6,
        z: 10 - random() * 122,
        size,
        phase: random() * 6,
      };
    });
    return { shafts, fog };
  }, [quality]);

  useFrame(() => {
    const time = windUniforms.uWindTime.value;
    // The beams grow with the light of the intro and breathe slowly; they soften in the high finale view.
    const light = state.dawn * (0.7 + Math.min(state.ambient, 1) * 0.3) * (1 - state.finale * 0.6);
    if (shaftsRef.current) {
      shaftsRef.current.children.forEach((shaft, index) => {
        const breathe = animate ? 0.75 + Math.sin(time * 0.35 + items.shafts[index].phase) * 0.25 : 1;
        // Seen from high above, the beams would read as stripes on the ground: they fade out in the finale.
        shaft.material.opacity = 0.34 * light * breathe * (1 - state.finale);
      });
    }
    if (poolsRef.current) {
      poolsRef.current.children.forEach((pool, index) => {
        const breathe = animate ? 0.8 + Math.sin(time * 0.35 + items.shafts[index].phase) * 0.2 : 1;
        pool.material.opacity = 0.15 * light * breathe;
      });
    }
    // The mist drifts sideways, and thins a little as the forest gets lit.
    if (fogRef.current) {
      fogRef.current.children.forEach((card, index) => {
        const item = items.fog[index];
        if (animate) card.position.x = item.x + Math.sin(time * 0.06 + item.phase) * 3;
        card.material.opacity = 0.09 * state.fog * (1 - Math.min(state.ambient, 1) * 0.35);
      });
    }
  });

  const shaft = getShaftTexture();
  const spark = getSparkTexture();
  return (
    <group>
      <group ref={shaftsRef}>
        {items.shafts.map((item, index) => (
          <mesh key={index} position={[item.x, 11, item.z]} rotation={[0, 0, item.tilt]}>
            <planeGeometry args={[item.width, 28]} />
            <meshBasicMaterial map={shaft} color="#e9d2a2" transparent opacity={0} blending={AdditiveBlending} depthWrite={false} side={DoubleSide} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <group ref={poolsRef}>
        {items.shafts.map((item, index) => (
          <mesh key={index} position={[item.footX, 0.05, item.z]} rotation={[-Math.PI / 2, 0, 0]} scale={[item.width * 1.6, item.width * 0.9, 1]}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={spark} color="#e9d2a2" transparent opacity={0} blending={AdditiveBlending} depthWrite={false} />
          </mesh>
        ))}
      </group>
      <group ref={fogRef}>
        {items.fog.map((item, index) => (
          <sprite key={index} position={[item.x, item.y, item.z]} scale={[item.size, item.size * 0.3, 1]}>
            <spriteMaterial map={spark} color="#8f9a90" transparent opacity={0} depthWrite={false} />
          </sprite>
        ))}
      </group>
    </group>
  );
}

/**
 * The forest around the path: the ground, conifers and broad trees, bushes, rocks, grass, small
 * flowers, pale mushrooms, the stream with its waterfall and bridge, the dusk sky, the sun shafts
 * and the mist. Every repeated thing is instanced, so the whole forest is a few dozen draw calls.
 *
 * state: the shared story numbers. quality: "high" or "low". animate: false stops the motion.
 */
export default function ForestEnvironment({ state, quality, animate }) {
  const kit = useForestKit();
  const layout = getForestLayout(quality);
  // The bushes, a little lower and smaller than the layout's sizes, so they read as undergrowth.
  const bushes = useMemo(
    () => layout.bushes.map((bush) => ({ ...bush, position: [bush.position[0], bush.position[1] * 0.6, bush.position[2]], scale: bush.scale.map((size) => size * 0.75) })),
    [layout],
  );

  // The wind clock: every swaying plant reads it in its shader.
  useFrame((_, delta) => {
    if (animate) windUniforms.uWindTime.value += Math.min(delta, 0.1);
  });

  return (
    <group>
      {/* The forest floor. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -50]} receiveShadow>
        <planeGeometry args={[220, 280]} />
        <meshStandardMaterial color={FOREST_COLORS.ground} roughness={1} />
      </mesh>
      <InstancedSet geometry={kit.disc} material={kit.plain} items={layout.patches} receiveShadow />
      <Trees layout={layout} kit={kit} />
      <HeroTree kit={kit} />
      <InstancedSet geometry={kit.canopy} material={kit.foliage} items={bushes} castShadow receiveShadow />
      <InstancedSet geometry={kit.rock} material={kit.stone} items={layout.rocks} castShadow receiveShadow />
      <InstancedSet geometry={kit.grassCone} material={kit.grass} items={layout.grass} />
      <InstancedSet geometry={kit.sphere} material={kit.plain} items={layout.flowers} />
      <Mushrooms layout={layout} kit={kit} />
      <Water animate={animate} />
      <Sky />
      <Atmosphere state={state} animate={animate} quality={quality} />
    </group>
  );
}
