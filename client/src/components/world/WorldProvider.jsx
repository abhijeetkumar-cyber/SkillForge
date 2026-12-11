// useMemo keeps the context value the same object between renders; useState holds the station.
import { useMemo, useState } from 'react';
// The context this provider fills.
import { WorldContext } from '@/context/worldContext';
// The staff workspace addresses (no 3D world there).
import { isStaffPath } from '@/constants/portal';

/**
 * Holds which island of the 3D world is on screen. It sits above the router (main.jsx),
 * so the world stays alive while pages change and the camera can fly between islands.
 */
export default function WorldProvider({ children }) {
  // The homepage ("/") has its own forest scene: start on "forest" there, so the sky world never
  // starts to download on the first page most visitors open.
  // The first station from the address: the forest on the homepage, none ("office") on a staff page.
  const [station, setStation] = useState(() => {
    const path = window.location.pathname;
    if (path === '/') return 'forest';
    return isStaffPath(path) ? 'office' : 'home';
  });
  // A new object only when the station changes, so readers do not re-render for nothing.
  const value = useMemo(() => ({ station, setStation }), [station]);
  return <WorldContext.Provider value={value}>{children}</WorldContext.Provider>;
}
