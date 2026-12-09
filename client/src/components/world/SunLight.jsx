// useRef holds the light; useFrame moves it.
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
// The islands.
import { WORLD_STATIONS } from '@/components/world/worldStations';

/**
 * The sun: a warm light that casts the soft cartoon shadows. It follows the island on screen,
 * so its small shadow area always covers what the camera sees.
 */
export default function SunLight({ station }) {
  const lightRef = useRef(null);
  useFrame((_, delta) => {
    const light = lightRef.current;
    if (!light) return;
    const [x, y, z] = (WORLD_STATIONS[station] ?? WORLD_STATIONS.home).position;
    // Glide toward the island, from the upper right front.
    const ease = Math.min(1, delta * 2);
    light.position.x += (x + 14 - light.position.x) * ease;
    light.position.y += (y + 24 - light.position.y) * ease;
    light.position.z += (z + 12 - light.position.z) * ease;
    light.target.position.set(light.position.x - 14, light.position.y - 24, light.position.z - 12);
    light.target.updateMatrixWorld();
  });
  return (
    <directionalLight
      ref={lightRef}
      position={[14, 24, 12]}
      intensity={2.1}
      color="#fff3dc"
      castShadow
      shadow-mapSize={[1024, 1024]}
      shadow-camera-left={-12}
      shadow-camera-right={12}
      shadow-camera-top={12}
      shadow-camera-bottom={-12}
      shadow-bias={-0.0005}
    />
  );
}
