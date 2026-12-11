// useContext reads the world context; useEffect tells the world after the page renders.
import { useContext, useEffect } from 'react';
// The world context.
import { WorldContext } from '@/context/worldContext';

/**
 * Fly the 3D world camera to this page's island.
 *   useWorldStation('courses');
 * Station ids are listed in components/world/worldStations.js ("lesson" shows the course island under a
 * cover, "office" and "forest" draw no island world).
 */
export default function useWorldStation(stationId) {
  // null outside the provider (for example in a test): then do nothing.
  const world = useContext(WorldContext);
  const setStation = world?.setStation;
  useEffect(() => {
    setStation?.(stationId);
  }, [setStation, stationId]);
}

/** The station the world shows now ("home" outside the provider). */
export function useCurrentStation() {
  return useContext(WorldContext)?.station ?? 'home';
}
