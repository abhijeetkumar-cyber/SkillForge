// Canvas creates the WebGL drawing area, the scene, the camera and the render loop.
import { Canvas } from '@react-three/fiber';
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
 * The 3D cartoon world behind every page: floating islands in a bright sky, drifting clouds,
 * pollen, the sun, and the snake mascot on the island on screen. Loaded lazily by WorldBackdrop.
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
      {/* Fog in the horizon colour fades far islands softly into the sky (depth). */}
      <fog attach="fog" args={[WORLD_COLORS.skyHorizon, 70, 210]} />
      <SkyDome />
      {/* Soft sky light from above and green light bounced from the grass below. */}
      <hemisphereLight args={['#d6efff', '#8bcf6a', 1.25]} />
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
