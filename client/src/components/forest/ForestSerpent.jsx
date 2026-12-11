// useEffect frees GPU memory on unmount; useMemo makes the shapes once; useRef holds the moving parts.
import { useEffect, useMemo, useRef } from 'react';
// useFrame runs a function on every drawn frame.
import { useFrame } from '@react-three/fiber';
// three.js parts for a body whose corners move every frame.
import { BufferAttribute, BufferGeometry, Color, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three';

// How many slices of corners run along the body, and how many corners go round each slice.
const SLICES = 120;
const SIDES = 14;
// The up direction.
const UP = new Vector3(0, 1, 0);
// The forward direction of the head before it is turned (+z).
const FORWARD = new Vector3(0, 0, 1);
// The head's own side direction (+x), turned with the head each frame.
const RIGHT = new Vector3(1, 0, 0);
// How far ahead on the path the eyes look while the serpent moves (world units).
const GAZE_AHEAD = 0.9;
// The widest turn of the pupils toward the way ahead (radians), and how outward each eye rests
// (a little: the slits face mostly forward, the way the head points, not out to the sides).
const GAZE_LIMIT = 0.6;
const EYE_OUTWARD = 0.3;
// How far the eyes lead a turn of the head itself (the slow look round): seconds of that turn.
const GAZE_LEAD = 0.6;

/**
 * The body shader: the base colour comes from a pattern drawn in the shader, not from a texture
 * file. Small diamond scales in deep emerald with near-black edges, darker saddles along the back,
 * a muted sage belly, and a fine broken champagne line along the spine. The scale centres are
 * glossier than their edges, so the light runs over the body as it moves.
 */
function makeBodyMaterial() {
  const material = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, metalness: 0.08 });
  // The pattern colours (three.js turns them into the linear values the shader works in).
  const uniforms = {
    uScale: { value: new Color('#1d5843') },
    uEdge: { value: new Color('#07110d') },
    uBelly: { value: new Color('#46544a') },
    uDorsal: { value: new Color('#c6a875') },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    // Each corner knows how far it is from the head (x) and where it is round the body (y).
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aScale;\nvarying vec2 vScale;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvScale = aScale;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uScale;\nuniform vec3 uEdge;\nuniform vec3 uBelly;\nuniform vec3 uDorsal;\nvarying vec2 vScale;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // 0 on the spine, 1 under the belly.
        float fromTop = min(vScale.y, 1.0 - vScale.y) * 2.0;
        // A diamond grid: the scales are long along the body, narrow round it.
        vec2 grid = vec2(vScale.x * 7.0, vScale.y * 18.0);
        vec2 cell = abs(fract(vec2(grid.x + grid.y, grid.x - grid.y) * 0.5) - 0.5);
        float scaleEdge = smoothstep(0.32, 0.5, max(cell.x, cell.y));
        vec3 skin = mix(uScale, uEdge, scaleEdge * 0.85);
        // Darker saddles across the back, slowly repeating along the body.
        float saddle = smoothstep(0.35, 0.95, sin(vScale.x * 2.4) * 0.5 + 0.5) * (1.0 - smoothstep(0.2, 0.6, fromTop));
        skin = mix(skin, uEdge, saddle * 0.55);
        // The muted belly.
        skin = mix(skin, uBelly, smoothstep(0.62, 0.92, fromTop));
        // The fine broken champagne line along the spine.
        float dorsal = (1.0 - smoothstep(0.012, 0.04, fromTop)) * step(0.35, fract(vScale.x * 3.2));
        skin = mix(skin, uDorsal, dorsal * 0.6);
        diffuseColor.rgb = skin;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        // Glossy scale centres, duller edges.
        roughnessFactor = mix(0.3, 0.62, scaleEdge);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // The spine line holds a trace of warm light, even in shadow.
        totalEmissiveRadiance += uDorsal * dorsal * 0.05;`,
      );
  };
  material.customProgramCacheKey = () => 'forest-serpent-scales';
  return material;
}

/**
 * The head shape: a long, flat wedge that narrows to a rounded snout, wider at the jaw hinges.
 * Its back sits on the neck (origin) and it reaches forward along +z.
 * width, height, length: the size in world units.
 */
function makeHeadGeometry(width, height, length) {
  const geometry = new SphereGeometry(1, 32, 20);
  const position = geometry.attributes.position;
  for (let index = 0; index < position.count; index += 1) {
    let x = position.getX(index);
    let y = position.getY(index);
    const z = position.getZ(index);
    // 0 at the back of the head, 1 at the tip of the snout.
    const front = (z + 1) / 2;
    // Narrower and flatter toward the snout.
    x *= 1 - 0.45 * front ** 1.6;
    y *= 1 - 0.32 * front;
    // A flat crown on top and a flatter jaw below.
    y *= y > 0 ? 0.82 : 0.7;
    position.setXYZ(index, x * width, y * height, (z + 0.55) * length * 0.5);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * The forest serpent: one smooth tapered body whose corners are placed along the path every frame,
 * with a slender head, small golden eyes with slit pupils, a hinged jaw and a forked tongue.
 * It is never a game control: its place and length come from the story numbers.
 *
 * curve:     a three.js curve the body lies on.
 * motionRef: a ref to { head, length, mouth, hop, look, slither } (the same numbers as SnakeCharacter):
 *              head    distance of the head along the curve, in world units
 *              length  body length in world units
 *              mouth   0 closed to 1 open (the jaw drops)
 *              hop     0 to 1: the head and neck lift a little
 *              look    the head turns left or right by this angle (radians); the neck bends with it
 *              slither 0 is a slow idle sway; 1 is a travelling slither (the S-wave stays on the ground)
 *              hidden  true: the serpent is not drawn and its frame work stops (a cameo that is not playing)
 * radius:    the body thickness at its widest. animate: false stops the sway, the tongue and the breathing.
 */
export default function ForestSerpent({ curve, motionRef, radius = 0.2, animate = true }) {
  const rootRef = useRef(null);
  const bodyRef = useRef(null);
  const headRef = useRef(null);
  const upperRef = useRef(null);
  const jawRef = useRef(null);
  const tongueRef = useRef(null);
  // The two pupil pivots (they turn on the eyeball), and the gaze: where the eyes look now and the head's last place.
  const pupilRefs = useRef([]);
  const gazeRef = useRef({ value: 0, lastHead: null, lastLook: 0 });
  const headSize = radius * 1.5;

  // The body: fixed triangles between slices, corners that change every frame.
  const body = useMemo(() => {
    const columns = SIDES + 1;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(SLICES * columns * 3), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(SLICES * columns * 3), 3));
    geometry.setAttribute('aScale', new BufferAttribute(new Float32Array(SLICES * columns * 2), 2));
    const indices = [];
    for (let slice = 0; slice < SLICES - 1; slice += 1) {
      for (let side = 0; side < SIDES; side += 1) {
        const a = slice * columns + side;
        const b = a + columns;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    geometry.setIndex(indices);
    // The corner angles round a slice, worked out once (0 is the spine, half way is the belly).
    const cos = new Float32Array(columns);
    const sin = new Float32Array(columns);
    for (let side = 0; side < columns; side += 1) {
      const angle = (side / SIDES) * Math.PI * 2;
      cos[side] = Math.cos(angle);
      sin[side] = Math.sin(angle);
    }
    return { geometry, material: makeBodyMaterial(), cos, sin };
  }, []);

  // The head parts and their materials.
  const head = useMemo(
    () => ({
      upper: makeHeadGeometry(headSize * 0.78, headSize * 0.5, headSize * 2.3),
      jaw: makeHeadGeometry(headSize * 0.7, headSize * 0.32, headSize * 2.1),
      skin: new MeshStandardMaterial({ color: '#163f31', roughness: 0.34, metalness: 0.08 }),
      chin: new MeshStandardMaterial({ color: '#2e3a33', roughness: 0.5 }),
      eye: new MeshPhysicalMaterial({ color: '#a8823f', roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05, emissive: '#3a2a10', emissiveIntensity: 0.6 }),
      pupil: new MeshStandardMaterial({ color: '#050605', roughness: 0.2 }),
      tongue: new MeshStandardMaterial({ color: '#4a1519', roughness: 0.5 }),
    }),
    [headSize],
  );

  // Free the shapes and materials when the serpent unmounts.
  useEffect(
    () => () => {
      body.geometry.dispose();
      body.material.dispose();
      Object.values(head).forEach((part) => part.dispose());
    },
    [body, head],
  );

  // Helpers reused every frame (no new objects in the loop), and the curve length.
  const tools = useMemo(
    () => ({
      spine: Array.from({ length: SLICES }, () => new Vector3()),
      sizes: new Float32Array(SLICES),
      point: new Vector3(),
      tangent: new Vector3(),
      side: new Vector3(),
      up: new Vector3(),
      along: new Vector3(),
      look: new Vector3(),
      headPoint: new Vector3(),
      headDirection: new Vector3(),
      headSide: new Vector3(),
      ahead: new Vector3(),
      aheadTangent: new Vector3(),
      length: curve.getLength(),
    }),
    [curve],
  );

  /** The place and direction at a distance along the curve. Before the start, it goes straight back. */
  function sample(distance, point, tangent) {
    const total = tools.length;
    if (distance >= 0) {
      const u = Math.min(1, distance / total);
      curve.getPointAt(u, point);
      curve.getTangentAt(u, tangent);
    } else {
      curve.getPointAt(0, point);
      curve.getTangentAt(0, tangent);
      point.addScaledVector(tangent, distance);
    }
  }

  /** The body radius at a share of the length (0 the neck, 1 the tail tip): a slim neck, a full body, a long fine tail. */
  function thickness(share) {
    const neck = 0.74 + 0.26 * Math.min(1, share / 0.14);
    const tail = 1 - Math.max(0, (share - 0.32) / 0.68) ** 1.25 * 0.97;
    return radius * neck * tail;
  }

  useFrame((frame, delta) => {
    const motion = motionRef.current;
    const mesh = bodyRef.current;
    const headGroup = headRef.current;
    if (!motion || !mesh || !headGroup) return;
    // A hidden serpent is not drawn, and the body is not rebuilt (no work while it is off stage).
    if (rootRef.current) rootRef.current.visible = !motion.hidden;
    if (motion.hidden) return;
    const time = animate ? frame.clock.elapsedTime : 0;
    const { spine, sizes, point, tangent, side, up, along, look, headPoint, headDirection } = tools;
    const bodyLength = Math.max(0.5, motion.length);
    const headDistance = Math.min(motion.head, tools.length);
    const slither = motion.slither ?? 0;
    const hop = motion.hop ?? 0;
    const mouth = motion.mouth ?? 0;

    // The head first: it sits on the path and looks along it, turned by "look".
    sample(headDistance, headPoint, tangent);
    const neckSize = thickness(0);
    // A small lift of the head and neck (the old hop), and a slow breath when the serpent rests.
    const breathe = animate ? Math.sin(time * 1.3) * 0.02 * (1 - slither) : 0;
    const lift = hop * radius * 2.4 + breathe;
    headGroup.position.set(headPoint.x, headPoint.y + neckSize * 0.95 + lift, headPoint.z);
    look.copy(headGroup.position).add(tangent);
    headGroup.lookAt(look);
    if (motion.look) headGroup.rotateY(motion.look);
    // The head tilts up a little as it lifts, and nods very slightly when idle.
    headGroup.rotateX(-hop * 0.35 + (animate ? Math.sin(time * 0.9) * 0.03 * (1 - slither) : 0));
    headGroup.scale.setScalar(1 + mouth * 0.06);
    // The direction the head looks (the neck bends toward it).
    headDirection.copy(FORWARD).applyQuaternion(headGroup.quaternion);
    headDirection.y = 0;
    headDirection.normalize();
    const neckLength = Math.min(1.1, bodyLength * 0.3);

    // The eyes follow the way the serpent moves: while it travels forward, both pupils turn toward the
    // path a little ahead (into a bend before the head turns); while it rests they ease back to the front.
    const gaze = gazeRef.current;
    const moved = gaze.lastHead === null ? 0 : headDistance - gaze.lastHead;
    gaze.lastHead = headDistance;
    // How fast the head turns on its own (the look round), in radians a second.
    const lookNow = motion.look ?? 0;
    const turning = delta > 0 ? (lookNow - gaze.lastLook) / delta : 0;
    gaze.lastLook = lookNow;
    let gazeTarget = 0;
    if (animate && moved > 0.0004) {
      const { ahead, aheadTangent, headSide } = tools;
      sample(headDistance + GAZE_AHEAD, ahead, aheadTangent);
      // The way ahead, seen from the head: its angle from the head's front, toward the head's own side.
      ahead.sub(headPoint);
      ahead.y = 0;
      headSide.copy(RIGHT).applyQuaternion(headGroup.quaternion);
      headSide.y = 0;
      gazeTarget = Math.atan2(ahead.dot(headSide), ahead.dot(headDirection));
    }
    // When the head turns, the eyes go first, a little ahead of the turn (the same sign as the turn).
    if (animate) gazeTarget += turning * GAZE_LEAD;
    gazeTarget = Math.max(-GAZE_LIMIT, Math.min(GAZE_LIMIT, gazeTarget));
    // Ease toward the target (no jumps), the same for both eyes, so they look the same way.
    gaze.value += (gazeTarget - gaze.value) * Math.min(1, (delta || 0.016) * 6);
    pupilRefs.current.forEach((pivot, index) => {
      if (!pivot) return;
      const eyeSide = index === 0 ? -1 : 1;
      pivot.rotation.y = eyeSide * EYE_OUTWARD + gaze.value;
    });

    // The spine: a point every few centimetres from the head back to the tail tip.
    for (let slice = 0; slice < SLICES; slice += 1) {
      const share = slice / (SLICES - 1);
      const distance = share * bodyLength;
      sample(headDistance - distance, point, tangent);
      // The sway: a slow wave when resting, an S-wave fixed on the ground when travelling.
      side.crossVectors(tangent, UP).normalize();
      const idleWave = Math.sin(time * 1.4 - distance * 2.2) * radius * 0.3;
      const groundWave = Math.sin((headDistance - distance) * 1.9) * radius * 1.25;
      const sway = animate ? (idleWave * (1 - slither) + groundWave * slither) * Math.min(1, distance / 0.6) : 0;
      point.addScaledVector(side, sway);
      // The neck bends toward where the head looks.
      if (distance < neckLength) {
        const bend = (1 - distance / neckLength) ** 2;
        point.x += (headPoint.x - headDirection.x * distance - point.x) * bend;
        point.z += (headPoint.z - headDirection.z * distance - point.z) * bend;
      }
      sizes[slice] = thickness(share);
      // It lies on the ground; the head lift fades along the neck.
      const neckLift = lift * Math.max(0, 1 - distance / (neckLength * 1.4)) ** 2;
      spine[slice].set(point.x, point.y + sizes[slice] * 0.9 + neckLift, point.z);
    }

    // The skin: a flattened circle of corners round each spine point, facing along the body.
    const positions = body.geometry.attributes.position.array;
    const normals = body.geometry.attributes.normal.array;
    const scales = body.geometry.attributes.aScale.array;
    const columns = SIDES + 1;
    for (let slice = 0; slice < SLICES; slice += 1) {
      // The direction along the body, from the points before and after this one.
      const ahead = spine[Math.max(0, slice - 1)];
      const behind = spine[Math.min(SLICES - 1, slice + 1)];
      along.subVectors(ahead, behind).normalize();
      side.crossVectors(along, UP).normalize();
      up.crossVectors(side, along).normalize();
      const center = spine[slice];
      const size = sizes[slice];
      const distance = (slice / (SLICES - 1)) * bodyLength;
      for (let corner = 0; corner < columns; corner += 1) {
        const cos = body.cos[corner];
        const sin = body.sin[corner];
        const index = slice * columns + corner;
        // The body is a little flatter than round (wide belly on the ground).
        positions[index * 3] = center.x + up.x * cos * size * 0.86 + side.x * sin * size;
        positions[index * 3 + 1] = center.y + up.y * cos * size * 0.86 + side.y * sin * size;
        positions[index * 3 + 2] = center.z + up.z * cos * size * 0.86 + side.z * sin * size;
        // The normal of a flattened circle.
        const nx = up.x * cos / 0.86 + side.x * sin;
        const ny = up.y * cos / 0.86 + side.y * sin;
        const nz = up.z * cos / 0.86 + side.z * sin;
        const normalSize = Math.hypot(nx, ny, nz) || 1;
        normals[index * 3] = nx / normalSize;
        normals[index * 3 + 1] = ny / normalSize;
        normals[index * 3 + 2] = nz / normalSize;
        // Where this corner is on the body, for the scale pattern.
        scales[index * 2] = distance;
        scales[index * 2 + 1] = corner / SIDES;
      }
    }
    body.geometry.attributes.position.needsUpdate = true;
    body.geometry.attributes.normal.needsUpdate = true;
    body.geometry.attributes.aScale.needsUpdate = true;

    // The jaw drops and the upper head tilts back a little when the mouth opens.
    if (jawRef.current) jawRef.current.rotation.x = mouth * 0.5;
    if (upperRef.current) upperRef.current.rotation.x = -mouth * 0.18;
    // The tongue flicks out now and then (and stays out while the mouth is open).
    if (tongueRef.current) {
      const flick = animate ? Math.max(0, Math.sin(time * 9)) * (time % 4.5 < 0.5 ? 1 : 0) : 0;
      tongueRef.current.scale.z = 0.01 + Math.max(flick, mouth * 0.8);
    }
  });

  // Where the eyes sit: on the sides of the head, in front of the middle, a little above the jaw line.
  const eyeSize = headSize * 0.1;
  const eyeX = headSize * 0.57;
  const eyeY = headSize * 0.12;
  const eyeZ = headSize * 0.78;
  return (
    <group ref={rootRef}>
      {/* The body: one smooth skin, drawn and shadowed in one call. */}
      <mesh ref={bodyRef} geometry={body.geometry} material={body.material} castShadow receiveShadow frustumCulled={false} />
      {/* The head. Its front is +z (lookAt turns +z toward the path ahead). */}
      <group ref={headRef}>
        {/* The upper head turns about a hinge at its back. */}
        <group ref={upperRef}>
          <mesh geometry={head.upper} material={head.skin} castShadow />
          {/* The eyes: small golden glossy beads with a thin vertical slit. The slit sits on the front of
              each eyeball, a little outward (a pivot turns it), and both slits turn toward the way the serpent moves. */}
          {[-1, 1].map((eyeSide, index) => (
            <group key={eyeSide} position={[eyeSide * eyeX, eyeY, eyeZ]}>
              <mesh material={head.eye}>
                <sphereGeometry args={[eyeSize, 16, 12]} />
              </mesh>
              <group
                ref={(element) => {
                  pupilRefs.current[index] = element;
                }}
                rotation={[0, eyeSide * EYE_OUTWARD, 0]}
              >
                <mesh material={head.pupil} position={[0, 0, eyeSize * 0.9]} scale={[eyeSize * 0.26, eyeSize * 0.8, eyeSize * 0.16]}>
                  <sphereGeometry args={[1, 10, 8]} />
                </mesh>
              </group>
            </group>
          ))}
        </group>
        {/* The lower jaw: inside the head when closed, it drops when the mouth opens. */}
        <mesh ref={jawRef} geometry={head.jaw} material={head.chin} position={[0, -headSize * 0.12, 0]} />
        {/* The forked tongue, two fine strands that flick out of the snout. */}
        <group ref={tongueRef} position={[0, -headSize * 0.1, headSize * 1.7]}>
          {[-1, 1].map((fork) => (
            <mesh key={fork} material={head.tongue} position={[fork * headSize * 0.04, 0, headSize * 0.3]} rotation={[0, fork * 0.18, 0]}>
              <boxGeometry args={[headSize * 0.035, headSize * 0.025, headSize * 0.6]} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}
