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
 * track in the clear spot of the island. Decoration only; it never stands for progress.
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
  const motionRef = useRef({ head: 0, length: 3.2, mouth: 0, hop: 0 });
  useFrame((_, delta) => {
    if (animate) motionRef.current.head += delta * 0.9;
  });
  return <SnakeCharacter curve={curve} motionRef={motionRef} radius={0.26} animate={animate} />;
}
