// Canvas creates the WebGL drawing area, the scene, the camera and the render loop.
import { Canvas } from '@react-three/fiber';
// Drops the one known console notice of React Three Fiber 9 (THREE.Clock); see threeConsole.js.
import '@/components/world/threeConsole';
// The parts of the world.
import CameraDirector from '@/components/world/CameraDirector';
import CloudLayer from '@/components/world/CloudLayer';
import FloatingIsland from '@/components/world/FloatingIsland';
import PollenField from '@/components/world/PollenField';
import SkyDome from '@/components/world/SkyDome';
import SunLight from '@/components/world/SunLight';
import WorldMascot from '@/components/world/WorldMascot';
// The islands and the colours.
import { WORLD_STATIONS } from '@/components/world/worldStations';
import { WORLD_COLORS } from '@/components/world/toon';

/**
 * The 3D world behind the trainee pages: floating forest islands in a deep green and gold sky, drifting
 * clouds, golden pollen, the warm sun, and the snake mascot that wanders on the island on screen.
 * Loaded lazily by WorldBackdrop. Since 4.47 it has the landing page colours; the movement is the original.
 *
 * station: the island the camera shows. animate: false for less motion.
 */
export default function WorldCanvas({ station, animate }) {
  const current = WORLD_STATIONS[station] ?? WORLD_STATIONS.home;
  // dpr at most 1.5: the world is a backdrop, so a lower pixel count keeps pages fast.
  // frameloop "demand" with less motion: draw only when something changes.
  return (
    <Canvas
      dpr={[1, 1.5]}
      shadows="percentage"
      frameloop={animate ? 'always' : 'demand'}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ position: [0, 9, 20], fov: 40, near: 0.5, far: 1000 }}
    >
      {/* Fog in the horizon colour fades far islands softly into the sky (depth). SkyDome gives it the horizon colour. */}
      <fog attach="fog" args={[WORLD_COLORS.skyHorizon, 70, 210]} />
      <SkyDome />
      {/* Warm golden sky light from above and emerald light bounced from the grass below. */}
      <hemisphereLight args={['#f1e3b8', '#286b50', 1.15]} />
      <SunLight station={station} />
      <CameraDirector station={station} animate={animate} />
      <CloudLayer animate={animate} />
      {/* Every island. The mascot lives on the island on screen. */}
      {Object.entries(WORLD_STATIONS).map(([id, island]) => (
        <FloatingIsland key={id} station={island} animate={animate}>
          {id === station && <WorldMascot radius={island.radius} animate={animate} />}
        </FloatingIsland>
      ))}
      <PollenField center={current.position} animate={animate} />
    </Canvas>
  );
}
