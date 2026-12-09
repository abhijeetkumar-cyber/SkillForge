/**
 * The islands of the SkillForge world. Each page has its own island ("station");
 * the camera flies to it when the page opens (useWorldStation).
 *
 * position: the island centre in the world. radius: the island size.
 * trees, pines, flowers: how many of each. props: the landmark buildings on the island.
 * seed: fixes where trees and flowers grow, so the island looks the same every visit.
 */
export const WORLD_STATIONS = {
  // The landing island: the snake mascot, a waterfall and a big signpost.
  home: { position: [0, 0, 0], radius: 7, trees: 7, pines: 3, flowers: 26, props: ['signpost', 'waterfall'], seed: 11 },
  // The dashboard: the village square with a windmill.
  dashboard: { position: [34, 4, -20], radius: 6.5, trees: 5, pines: 4, flowers: 20, props: ['windmill', 'house'], seed: 23 },
  // The course world: a wide meadow of paths.
  courses: { position: [-34, 2, -24], radius: 7.5, trees: 6, pines: 6, flowers: 30, props: ['arch', 'signpost'], seed: 37 },
  // One course and its lessons: the library island.
  course: { position: [-64, 7, -58], radius: 6, trees: 4, pines: 3, flowers: 18, props: ['books', 'waterfall'], seed: 41 },
  // The career quest: a tall mountain path.
  path: { position: [62, 8, -56], radius: 6.5, trees: 3, pines: 8, flowers: 14, props: ['arch', 'windmill'], seed: 53 },
  // Learning resources: the tower of books.
  resources: { position: [-36, -2, 26], radius: 6, trees: 5, pines: 3, flowers: 22, props: ['books', 'house'], seed: 67 },
  // A profile: a cosy cottage.
  profile: { position: [34, -1, 24], radius: 5.5, trees: 4, pines: 2, flowers: 24, props: ['house', 'signpost'], seed: 71 },
  // People: the village of houses.
  people: { position: [66, 2, 6], radius: 7, trees: 4, pines: 4, flowers: 18, props: ['house', 'house2', 'house3'], seed: 83 },
  // Log in and invites: the gate of the world.
  auth: { position: [0, 5, -64], radius: 6, trees: 5, pines: 5, flowers: 20, props: ['arch', 'signpost'], seed: 97 },
  // Page not found or an error: a small lost rock with a signpost.
  lost: { position: [-66, -6, 12], radius: 4.5, trees: 2, pines: 3, flowers: 8, props: ['signpost'], seed: 101 },
};

/** Every station id. */
export const STATION_IDS = Object.keys(WORLD_STATIONS);
