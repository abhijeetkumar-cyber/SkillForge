// useMemo keeps the context value the same object between renders; useState holds the station.
import { useMemo, useState } from 'react';
// The context this provider fills.
import { WorldContext } from '@/context/worldContext';

/**
 * Holds which island of the 3D world is on screen. It sits above the router (main.jsx),
 * so the world stays alive while pages change and the camera can fly between islands.
 */
export default function WorldProvider({ children }) {
  // The home island first.
  const [station, setStation] = useState('home');
  // A new object only when the station changes, so readers do not re-render for nothing.
  const value = useMemo(() => ({ station, setStation }), [station]);
  return <WorldContext.Provider value={value}>{children}</WorldContext.Provider>;
}
