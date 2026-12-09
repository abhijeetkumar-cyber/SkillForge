// createContext makes a "channel" that any component below the provider can read.
import { createContext } from 'react';

/**
 * The 3D world context. WorldProvider fills it with:
 *   station:    the id of the island the camera shows now (see worldStations.js)
 *   setStation: a function a page calls to fly the camera to its island
 * Pages call useWorldStation('courses') instead of reading this directly.
 */
export const WorldContext = createContext(null);
