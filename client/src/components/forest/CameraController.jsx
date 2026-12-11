// useEffect adds the pointer listener; useMemo makes the helpers once; useRef holds the pointer and the first frame.
import { useEffect, useMemo, useRef } from 'react';
// useFrame runs every frame; useThree gives the camera and the canvas size.
import { useFrame, useThree } from '@react-three/fiber';
// three.js: easing helpers and vectors.
import { MathUtils, Vector3 } from 'three';
// The path the camera travels along.
import { getForestPath } from '@/components/forest/forestPath';
// The places (where each one stands, and which side its panel is on).
import { CHAPTERS } from '@/components/forest/forestStory';

// The finale view: high over the whole lit forest.
const FINALE = { position: new Vector3(20, 44, -24), target: new Vector3(0, 0, -60) };
// The opening view, as an offset from the first travel view: a little higher and further back.
// The opening only settles from it (no long flight), so the page feels like a site, not a film.
const OPENING_OFFSET = new Vector3(-1.2, 2.6, 4.5);
// How far the pointer moves the camera (world units): a small depth parallax, never a game control.
const PARALLAX = { x: 0.5, y: 0.28, look: 0.18 };

/** Mix vector "into" toward "toward" by amount (0 keeps into, 1 gives toward). */
function mix(into, toward, amount) {
  return into.lerp(toward, Math.min(1, Math.max(0, amount)));
}

/**
 * The camera of the forest. It travels along the path by itself (the scroll moves its travel
 * point) and blends three more shots by the story numbers:
 *   the opening settle -> travelling along the path -> showing a place (reveal) -> the finale view.
 * The result is eased (damped) every frame, so the camera never jumps, even when the scroll does.
 * With a mouse, the pointer moves the camera a little (parallax), so the forest has depth.
 * When a place is shown, the picture shifts to make room for its panel: away from the panel's side
 * on wide screens (the panels alternate right and left), up on phones (the panel is low).
 *
 * animate: false stops the parallax and the slow drift.
 */
export default function CameraController({ state, animate }) {
  const camera = useThree((three) => three.camera);
  const size = useThree((three) => three.size);
  const firstFrame = useRef(true);
  // The pointer as -1 to 1 across and down the window (0, 0 is the middle); eased each frame.
  const pointer = useRef({ x: 0, y: 0, easedX: 0, easedY: 0 });
  // Helpers reused every frame (no new objects in the loop).
  const tools = useMemo(
    () => ({
      head: new Vector3(),
      tangent: new Vector3(),
      position: new Vector3(),
      target: new Vector3(),
      shot: new Vector3(),
      shotTarget: new Vector3(),
      place: new Vector3(),
      stop: new Vector3(),
      away: new Vector3(),
      smoothPosition: new Vector3(),
      smoothTarget: new Vector3(),
      offsetX: 0,
    }),
    [],
  );

  // The pointer parallax: only with a mouse or trackpad (a touch has no hover to follow).
  useEffect(() => {
    if (!animate) return undefined;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    const move = (event) => {
      if (!fine.matches) return;
      pointer.current.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (event.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, [animate]);

  useFrame((frame, delta) => {
    const { curve, length } = getForestPath();
    const { head, tangent, position, target, shot, shotTarget, place, stop, away } = tools;
    // Tall screens (phones): the camera stands further back, so the place fits the width.
    const portrait = size.width / size.height < 1.1;
    const time = frame.clock.elapsedTime;
    const step = Math.min(delta, 0.1);

    // 1. Travelling: behind and above the travel point, looking a little ahead along the path.
    const u = Math.min(1, Math.max(0, (state.travel ?? 0) / length));
    curve.getPointAt(u, head);
    curve.getTangentAt(u, tangent);
    const back = portrait ? 1.35 : 1;
    position.set(head.x + (2.2 - tangent.x * 2.5) * back, 3.4 * back, head.z + 7.2 * back);
    target.copy(head).addScaledVector(tangent, 3.5);
    target.y += 0.8;

    // 2. The opening: a short settle from a little higher and further back.
    shot.copy(position).add(OPENING_OFFSET);
    position.copy(mix(shot, position, state.introCam));

    // 3. Showing a place: back and up from the path side, looking at the place.
    if (state.focus >= 0 && state.reveal > 0) {
      const chapter = CHAPTERS[state.focus];
      place.set(chapter.center[0], 0, chapter.center[1]);
      stop.set(chapter.stop[0], 0, chapter.stop[1]);
      away.copy(stop).sub(place).normalize();
      shot.copy(stop).addScaledVector(away, 6.5);
      shot.y = 5.2 * back;
      shot.z += 7.5 * back;
      shotTarget.copy(place).lerp(stop, 0.3);
      shotTarget.y = 1.6;
      position.copy(mix(position, shot, state.reveal));
      target.copy(mix(target, shotTarget, state.reveal));
    }

    // 4. The finale: high over the forest.
    if (state.finale > 0) {
      position.copy(mix(position, FINALE.position, state.finale));
      target.copy(mix(target, FINALE.target, state.finale));
    }

    // The parallax and a very slow drift (the camera breathes; it never shakes).
    if (animate) {
      const p = pointer.current;
      p.easedX = MathUtils.damp(p.easedX, p.x, 2.2, step);
      p.easedY = MathUtils.damp(p.easedY, p.y, 2.2, step);
      position.x += p.easedX * PARALLAX.x + Math.sin(time * 0.31) * 0.06;
      position.y += -p.easedY * PARALLAX.y + Math.sin(time * 0.23) * 0.04;
      target.x += p.easedX * PARALLAX.look;
    }

    // Ease toward the shot. The first frame (and a still camera) goes there at once.
    if (firstFrame.current || !animate) {
      tools.smoothPosition.copy(position);
      tools.smoothTarget.copy(target);
      firstFrame.current = false;
    } else {
      tools.smoothPosition.set(
        MathUtils.damp(tools.smoothPosition.x, position.x, 3.2, step),
        MathUtils.damp(tools.smoothPosition.y, position.y, 3.2, step),
        MathUtils.damp(tools.smoothPosition.z, position.z, 3.2, step),
      );
      tools.smoothTarget.set(
        MathUtils.damp(tools.smoothTarget.x, target.x, 3.6, step),
        MathUtils.damp(tools.smoothTarget.y, target.y, 3.6, step),
        MathUtils.damp(tools.smoothTarget.z, target.z, 3.6, step),
      );
    }
    camera.position.copy(tools.smoothPosition);
    camera.lookAt(tools.smoothTarget);
    // The floating dust gathers round the point the camera looks at.
    state.view.x = tools.smoothTarget.x;
    state.view.y = tools.smoothTarget.y;
    state.view.z = tools.smoothTarget.z;

    // Room for the panel: the picture shifts away from the panel's side (eased, so a change of
    // side between two features is a smooth slide of the whole forest, not a jump).
    const room = state.reveal * (1 - state.finale);
    const width = size.width;
    const height = size.height;
    const side = state.focus >= 0 && CHAPTERS[state.focus].side === 'left' ? -1 : 1;
    tools.offsetX = MathUtils.damp(tools.offsetX, width * 0.16 * room * side, 3, step);
    if (portrait) camera.setViewOffset(width, height, 0, height * 0.2 * room, width, height);
    else camera.setViewOffset(width, height, tools.offsetX, 0, width, height);
  });

  return null;
}
