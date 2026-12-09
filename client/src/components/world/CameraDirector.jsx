// useEffect starts a flight when the station changes; useMemo and useRef keep helper objects.
import { useEffect, useMemo, useRef } from 'react';
// useFrame runs every frame; useThree gives the camera, the canvas size and invalidate().
import { useFrame, useThree } from '@react-three/fiber';
// Vector3 is a 3D point.
import { Vector3 } from 'three';
// GSAP runs the flight timeline (a progress number from 0 to 1).
import gsap from 'gsap';
// The islands.
import { WORLD_STATIONS } from '@/components/world/worldStations';

// How long a flight between islands takes, in seconds, and how high it arcs.
const FLIGHT_SECONDS = 2.2;
const FLIGHT_LIFT = 9;

/**
 * Moves the camera of the world. When a page opens, the camera flies along an arc to that
 * page's island (GSAP). While on an island it sways a little and rises a bit as the page scrolls.
 * On wide screens the island sits to the right, so the page panels on the left do not cover it.
 *
 * station: the island id. animate: false jumps at once and stays still (less motion).
 */
export default function CameraDirector({ station, animate }) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  // The flight: start camera place and look point, and the progress (0 = start, 1 = there).
  const flight = useMemo(() => ({ fromPosition: new Vector3(), fromLook: new Vector3(), progress: 1 }), []);
  // Reused points.
  const points = useMemo(() => ({ position: new Vector3(), look: new Vector3(), currentLook: new Vector3(0, 0, 0) }), []);
  // The first station: no flight, start there.
  const firstRef = useRef(true);

  /** Where the camera should be for an island, for the current screen shape. */
  function wanted(stationId, position, look) {
    const island = WORLD_STATIONS[stationId] ?? WORLD_STATIONS.home;
    const aspect = size.width / Math.max(1, size.height);
    // 0 on phones (island in the middle), 1 on wide screens (island to the right).
    const wide = Math.min(1, Math.max(0, (aspect - 1) / 0.7));
    // Further back on narrow screens, so the island still fits.
    const distance = aspect < 1 ? 1.35 : 1;
    const [x, y, z] = island.position;
    look.set(x - 7 * wide, y + 1.2, z);
    position.set(look.x - 2, look.y + 7.5 * distance, look.z + 19 * distance);
  }

  // A new station: fly there (or jump when motion is reduced or on the first load).
  useEffect(() => {
    if (firstRef.current || !animate) {
      firstRef.current = false;
      flight.progress = 1;
      invalidate();
      return undefined;
    }
    flight.fromPosition.copy(camera.position);
    flight.fromLook.copy(points.currentLook);
    flight.progress = 0;
    const tween = gsap.to(flight, { progress: 1, duration: FLIGHT_SECONDS, ease: 'power2.inOut' });
    return () => tween.kill();
  }, [station, animate, camera, flight, points, invalidate]);

  useFrame((state) => {
    wanted(station, points.position, points.look);
    // Page scroll lifts the camera a little (parallax), up to 6 units.
    const scroll = Math.min(window.scrollY, 1500) * 0.004;
    points.position.y += scroll;
    points.look.y += scroll * 0.6;
    // Gentle idle sway, like a hovering camera.
    if (animate) {
      const time = state.clock.elapsedTime;
      points.position.x += Math.sin(time * 0.21) * 0.5;
      points.position.y += Math.sin(time * 0.33) * 0.25;
    }
    if (flight.progress < 1) {
      // On the way: blend from the start to the goal, lifted in the middle of the flight.
      const p = flight.progress;
      camera.position.lerpVectors(flight.fromPosition, points.position, p);
      camera.position.y += Math.sin(Math.PI * p) * FLIGHT_LIFT;
      points.currentLook.lerpVectors(flight.fromLook, points.look, p);
    } else {
      // There: follow the goal smoothly (screen resize, scroll).
      camera.position.lerp(points.position, animate ? 0.08 : 1);
      points.currentLook.lerp(points.look, animate ? 0.08 : 1);
    }
    camera.lookAt(points.currentLook);
  });

  return null;
}
