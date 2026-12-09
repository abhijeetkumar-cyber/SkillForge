// useMemo makes the water texture once; useRef holds the parts that move.
import { useMemo, useRef } from 'react';
// useFrame runs a function on every drawn frame.
import { useFrame } from '@react-three/fiber';
// CanvasTexture: the water stripes. RepeatWrapping lets the stripes scroll forever. DoubleSide: both faces.
import { CanvasTexture, DoubleSide, RepeatWrapping } from 'three';
// Cartoon shading and colours.
import { WORLD_COLORS, getToonGradient } from '@/components/world/toon';

/** A toon material with this colour (shorter to write in every part below). */
function Toon({ color, ...props }) {
  return <meshToonMaterial color={color} gradientMap={getToonGradient()} {...props} />;
}

/** A small house: cream walls, a four-sided roof, a door, a lit window and a chimney. */
function House({ roof = WORLD_COLORS.roof, scale = 1 }) {
  return (
    <group scale={scale}>
      <mesh position={[0, 0.6, 0]} castShadow>
        <boxGeometry args={[1.5, 1.2, 1.3]} />
        <Toon color={WORLD_COLORS.wall} />
      </mesh>
      {/* The roof: a four-sided cone turned 45 degrees so its edges line up with the walls. */}
      <mesh position={[0, 1.65, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[1.25, 0.95, 4]} />
        <Toon color={roof} />
      </mesh>
      <mesh position={[0, 0.38, 0.66]}>
        <boxGeometry args={[0.38, 0.72, 0.04]} />
        <Toon color={WORLD_COLORS.woodDark} />
      </mesh>
      {/* The window glows a little, like a lamp inside. */}
      <mesh position={[0.45, 0.78, 0.66]}>
        <boxGeometry args={[0.3, 0.3, 0.04]} />
        <meshBasicMaterial color="#ffe7a3" />
      </mesh>
      <mesh position={[0.42, 1.85, -0.2]}>
        <boxGeometry args={[0.22, 0.6, 0.22]} />
        <Toon color={WORLD_COLORS.rock} />
      </mesh>
    </group>
  );
}

/** A windmill whose four sails turn slowly. */
function Windmill({ animate }) {
  const sailsRef = useRef(null);
  useFrame((_, delta) => {
    if (animate && sailsRef.current) sailsRef.current.rotation.z += delta * 0.8;
  });
  return (
    <group>
      {/* The tower, wider at the bottom, and its roof cap. */}
      <mesh position={[0, 1.3, 0]} castShadow>
        <cylinderGeometry args={[0.45, 0.72, 2.6, 8]} />
        <Toon color={WORLD_COLORS.wall} />
      </mesh>
      <mesh position={[0, 2.85, 0]} castShadow>
        <coneGeometry args={[0.62, 0.7, 8]} />
        <Toon color={WORLD_COLORS.roof} />
      </mesh>
      {/* The sails: four wooden boards round a hub on the front. */}
      <group ref={sailsRef} position={[0, 2.35, 0.55]}>
        {[0, 1, 2, 3].map((index) => (
          <mesh key={index} rotation={[0, 0, (index * Math.PI) / 2]} position={[0, 0, 0]}>
            <boxGeometry args={[0.3, 2.2, 0.05]} />
            <Toon color={WORLD_COLORS.sand} />
          </mesh>
        ))}
        <mesh>
          <sphereGeometry args={[0.16, 10, 8]} />
          <Toon color={WORLD_COLORS.woodDark} />
        </mesh>
      </group>
    </group>
  );
}

/** A wooden signpost with two arrow boards. */
function Signpost() {
  return (
    <group>
      <mesh position={[0, 0.9, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.1, 1.8, 6]} />
        <Toon color={WORLD_COLORS.woodDark} />
      </mesh>
      <mesh position={[0.25, 1.45, 0]} rotation={[0, 0, 0.06]} castShadow>
        <boxGeometry args={[1.1, 0.32, 0.08]} />
        <Toon color={WORLD_COLORS.wood} />
      </mesh>
      <mesh position={[-0.22, 1.02, 0]} rotation={[0, 0.3, -0.08]} castShadow>
        <boxGeometry args={[0.95, 0.3, 0.08]} />
        <Toon color={WORLD_COLORS.wood} />
      </mesh>
    </group>
  );
}

/** A stone arch with green vines, like a gate into a new area. */
function Arch() {
  return (
    <group>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 1.05, 0.75, 0]} castShadow>
          <boxGeometry args={[0.42, 1.5, 0.42]} />
          <Toon color={WORLD_COLORS.rock} />
        </mesh>
      ))}
      {/* Half a donut over the pillars. args: radius, thickness, sides, segments, arc (half a turn). */}
      <mesh position={[0, 1.5, 0]} castShadow>
        <torusGeometry args={[1.05, 0.22, 8, 16, Math.PI]} />
        <Toon color={WORLD_COLORS.rock} />
      </mesh>
      {[-0.7, -0.2, 0.4, 0.85].map((x) => (
        <mesh key={x} position={[x, 1.5 + Math.cos(x) * 0.95, 0.22]}>
          <icosahedronGeometry args={[0.2, 0]} />
          <Toon color={WORLD_COLORS.leafLight} flatShading />
        </mesh>
      ))}
    </group>
  );
}

// The colours of the books in the tower.
const BOOK_COLORS = ['#ef4f6c', '#5cc4f0', '#ffb84d', '#8fdc5a', '#b48cff', '#ff8a3d'];

/** A tower of big books, each turned a little, with an open book on top. */
function BookTower() {
  return (
    <group>
      {BOOK_COLORS.map((color, index) => (
        <mesh key={color} position={[0, 0.2 + index * 0.36, 0]} rotation={[0, index * 0.35, 0]} castShadow>
          <boxGeometry args={[1.3 - index * 0.08, 0.32, 0.95 - index * 0.05]} />
          <Toon color={color} />
        </mesh>
      ))}
      {/* The open book: two pages tilted up like a V. */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.28, 2.35, 0]} rotation={[0, 0, side * -0.25]}>
          <boxGeometry args={[0.55, 0.04, 0.7]} />
          <Toon color={WORLD_COLORS.wall} />
        </mesh>
      ))}
    </group>
  );
}

/** A pond at the island edge that spills over in a waterfall with moving water. */
function Waterfall({ radius, animate }) {
  // Light stripes on blue, drawn once; the texture scrolls down to look like falling water.
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    context.fillStyle = WORLD_COLORS.water;
    context.fillRect(0, 0, 32, 64);
    context.fillStyle = 'rgba(255,255,255,0.75)';
    [6, 22, 40, 52].forEach((y, index) => context.fillRect(index % 2 ? 4 : 14, y, 12, 5));
    const made = new CanvasTexture(canvas);
    made.wrapS = RepeatWrapping;
    made.wrapT = RepeatWrapping;
    made.repeat.set(2, 3);
    return made;
  }, []);
  useFrame((_, delta) => {
    if (animate) texture.offset.y += delta * 0.9;
  });
  // The pond and the fall sit at the front right edge, facing the camera side.
  const angle = Math.PI * 0.28;
  const edge = radius * 0.93;
  return (
    <group rotation={[0, -angle, 0]}>
      {/* The pond: a flat blue circle just above the grass. */}
      <mesh position={[0, 0.03, edge - 1.25]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.05, 20]} />
        <Toon color={WORLD_COLORS.water} />
      </mesh>
      {/* The fall: a long strip hanging from the rim, with the scrolling stripes. */}
      <mesh position={[0, -2.4, edge + 0.02]}>
        <planeGeometry args={[1.1, 4.8]} />
        <meshBasicMaterial map={texture} side={DoubleSide} transparent opacity={0.92} />
      </mesh>
    </group>
  );
}

/**
 * One landmark of an island, chosen by type:
 * house, house2, house3, windmill, signpost, arch, books, waterfall.
 */
export default function IslandLandmark({ type, position, radius, animate }) {
  // The waterfall places itself on the island edge, so it ignores the slot position.
  if (type === 'waterfall') return <Waterfall radius={radius} animate={animate} />;
  // Face the landmark a little toward the camera side.
  const turn = position[0] > 0 ? -0.35 : 0.35;
  return (
    <group position={position} rotation={[0, turn, 0]}>
      {type === 'house' && <House />}
      {type === 'house2' && <House roof="#5cc4f0" scale={0.85} />}
      {type === 'house3' && <House roof="#ffb84d" scale={0.75} />}
      {type === 'windmill' && <Windmill animate={animate} />}
      {type === 'signpost' && <Signpost />}
      {type === 'arch' && <Arch />}
      {type === 'books' && <BookTower />}
    </group>
  );
}
