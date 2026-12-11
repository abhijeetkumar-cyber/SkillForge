// useMemo makes the loop track once; useRef holds the snake's motion numbers.
import { useMemo, useRef } from 'react';
// useFrame runs every frame.
import { useFrame } from '@react-three/fiber';
// CatmullRomCurve3 is a smooth curve through points; Vector3 is a point.
import { CatmullRomCurve3, Vector3 } from 'three';
// The snake character.
import SnakeCharacter from '@/components/world/SnakeCharacter';

/**
 * The SkillForge snake mascot on the island on screen: it slithers slowly round a figure-of-eight
 * track in the clear spot of the island, stops now and then to look around, and goes on.
 * Decoration only; it never stands for progress.
 * radius: the island radius. animate: false keeps it still.
 */
export default function WorldMascot({ radius, animate }) {
  // A closed figure-of-eight track in front of the island centre.
  const curve = useMemo(() => {
    const centerZ = radius * 0.25;
    const points = Array.from({ length: 12 }, (_, index) => {
      const angle = (index / 12) * Math.PI * 2;
      return new Vector3(Math.sin(angle) * 2.4, 0, centerZ + Math.sin(angle * 2) * 1.1);
    });
    return new CatmullRomCurve3(points, true, 'centripetal');
  }, [radius]);
  // The motion numbers the snake reads every frame.
  const motionRef = useRef({ head: 0, length: 3.2, mouth: 0, hop: 0, look: 0, slither: 0 });
  // The snake's mood (4.47): it travels, slows down, stops to look left and right, then goes on.
  //   mode: 'move' or 'pause'. timer: seconds left in this mood. speed: the speed now (it eases).
  //   phase: the clock of the look-around. side: which way it looks first (1 or -1).
  const moodRef = useRef({ mode: 'move', timer: 7, speed: 0.9, phase: 0, side: 1 });
  useFrame((_, delta) => {
    if (!animate) return;
    const motion = motionRef.current;
    const mood = moodRef.current;
    // A long frame (a tab in the background) must not make the snake jump.
    const step = Math.min(delta, 0.1);
    mood.timer -= step;
    // Change the mood when its time is over: travel for 6 to 12 s, then stop for 1.6 to 3 s.
    if (mood.timer <= 0) {
      if (mood.mode === 'move') {
        mood.mode = 'pause';
        mood.timer = 1.6 + Math.random() * 1.4;
        mood.phase = 0;
        mood.side = Math.random() < 0.5 ? -1 : 1;
      } else {
        mood.mode = 'move';
        mood.timer = 6 + Math.random() * 6;
      }
    }
    // The speed eases to the original 0.9 units a second, or to a stop (no sudden starts).
    const targetSpeed = mood.mode === 'move' ? 0.9 : 0;
    mood.speed += (targetSpeed - mood.speed) * Math.min(1, step * 2.5);
    motion.head += step * mood.speed;
    // A travelling slither while it moves; the soft idle wiggle while it rests.
    motion.slither = (mood.speed / 0.9) * 0.6;
    // While it rests, the head turns to one side, then to the other (a slow look around).
    mood.phase += step;
    const targetLook = mood.mode === 'pause' ? Math.sin(mood.phase * 2.2) * 0.55 * mood.side : 0;
    motion.look += (targetLook - motion.look) * Math.min(1, step * 4);
  });
  return <SnakeCharacter curve={curve} motionRef={motionRef} radius={0.26} animate={animate} />;
}
