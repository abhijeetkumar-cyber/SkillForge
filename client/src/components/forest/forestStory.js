// The lucide-react icons of the six capability places.
import { ClipboardCheck, Hammer, KeyRound, LineChart, Route, UsersRound } from 'lucide-react';
// The home page of each role (the panel link of a role without its own page for a place).
import { homePathOf } from '@/constants/portal';
// The role values.
import { ROLES } from '@/constants/roles';

/**
 * The story of the forest landing page: the six feature places the camera travels to, where they
 * stand in the forest, what each one tells about SkillForge, the short serpent cameos, and when
 * (in scroll units) each part happens. The 3D scene, the scroll timeline and the HTML panels all
 * read this one file, so they stay in step. Every feature below is a real part of the app today.
 */

/**
 * The three acts of the journey (sections of the page). Each place belongs to one act.
 */
export const ACTS = {
  learning: { number: 'II', name: 'Learning and assessment' },
  training: { number: 'III', name: 'Training and course management' },
  supervision: { number: 'IV', name: 'Progress and supervision' },
};

/**
 * The six feature places, in the order the camera reaches them.
 *   kind:     which 3D sculpture the place shows (FeatureSetPieces.jsx)
 *   act:      the act (section) of the page it belongs to
 *   center:   the middle of the place in the forest [x, z] (the ground is y = 0)
 *   stop:     the point on the path where the camera stops to show the place
 *   light:    the colour of the light that turns on at the place (the landing palette only)
 *   mood:     the colour the air takes while the place is shown (each feature has its own air)
 *   side:     where the panel stands on wide screens ('right' or 'left'); the place is on the other side
 *   points:   three short facts; each one is true in the app today
 */
export const CHAPTERS = [
  {
    id: 'paths',
    kind: 'path',
    act: 'learning',
    icon: Route,
    name: 'Personalized learning paths',
    headline: 'A path for every person, in the right order.',
    text: 'Mandatory and assigned courses form one path, top to bottom. The next course opens when the one before it is complete. Trainers tailor each path.',
    points: ['Mandatory and assigned courses on one path', 'Locked until the course before is complete', 'Personal paths and group assignments'],
    center: [-9, -8],
    stop: [-3.2, -7],
    light: '#c6a875',
    mood: '#4a3d24',
    side: 'right',
  },
  {
    id: 'assessments',
    kind: 'assessment',
    act: 'learning',
    icon: ClipboardCheck,
    name: 'Checked learning',
    headline: 'Progress that is proven, not clicked.',
    text: 'A lesson completes only after real checks: read to the end, watch the video, answer the quiz. Each course ends with a final quiz and a final assignment.',
    points: ['Reading and watching checks before Mark complete', 'Limited attempts on every quiz', 'A final quiz and a final assignment in every course'],
    center: [9, -24],
    stop: [3.2, -23],
    light: '#e8dcc0',
    mood: '#2b3a33',
    side: 'left',
  },
  {
    id: 'builder',
    kind: 'builder',
    act: 'training',
    icon: Hammer,
    name: 'Course builder',
    headline: 'Build a course once. Publish it when it is ready.',
    text: 'Trainers shape modules, lessons, videos, PDFs and quizzes in a two-panel editor. Every change waits in a draft until it passes the publish checks.',
    points: ['Modules, lessons, materials and assessments', 'Drafts, preview and publish', 'Only published courses can be assigned'],
    center: [-9.5, -40],
    stop: [-3.2, -39],
    light: '#d9bf8f',
    mood: '#43392a',
    side: 'right',
  },
  {
    id: 'trainer',
    kind: 'constellation',
    act: 'training',
    icon: UsersRound,
    name: 'Trainer management',
    headline: 'Every trainee, with the right trainer.',
    text: 'Trainers follow their own trainees: they assign courses and due dates, review hand-ins, add personal PDFs, videos and links, and give one more attempt when it is needed.',
    points: ['Assign courses to one trainee or a group', 'Review hand-ins: pass or return with feedback', 'Personal resources and one more attempt'],
    center: [9.5, -58],
    stop: [3.4, -57],
    light: '#a9cdb8',
    mood: '#1e3b30',
    side: 'left',
  },
  {
    id: 'progress',
    kind: 'obelisk',
    act: 'supervision',
    icon: LineChart,
    name: 'Employee progress tracking',
    headline: 'See who is on track, and who is not.',
    text: 'Managers follow their team and trainers their trainees: status, current course, falling-behind flags and a full profile of each person. Reports export to CSV.',
    points: ['Status and falling-behind flags', 'A six-tab profile of each trainee', 'Report tables by department, trainer and course'],
    center: [-9, -75],
    stop: [-3, -74],
    light: '#c6a875',
    mood: '#283a37',
    side: 'right',
  },
  {
    id: 'admin',
    kind: 'library',
    act: 'supervision',
    icon: KeyRound,
    name: 'Administration',
    headline: 'Invite-only, and under control.',
    text: 'Admins invite people one at a time or in a batch, manage accounts and departments, assign trainers and set the rules for the whole company.',
    points: ['Invitations: one or many, resend, cancel', 'Accounts, roles, departments and trainers', 'Settings: invite validity, falling-behind days'],
    center: [9, -92],
    stop: [3, -91],
    light: '#efe6cf',
    mood: '#3a3830',
    side: 'left',
  },
];

/**
 * The serpent's short cameos. It is a side character: it shows only in these moments, never while
 * a feature panel is on screen, and never near the page text. Each cameo is a short curve that
 * starts and ends hidden in foliage (the cover clumps), next to the path.
 *   kind:   'peek' (comes out a little, looks, goes back) or 'cross' (crosses the path and leaves)
 *   at:     where it happens, as a share of the way between two places (from, to); the hero cameo
 *           uses 'start' (near the start of the path)
 *   side:   the side of the path it comes from (1 right, -1 left, as the camera looks along the path)
 *   ahead:  how far ahead of the camera it happens (world units), so it is seen small, never close
 */
export const CAMEOS = [
  { id: 'hero', kind: 'peek', at: 'start', side: 1, ahead: 9 },
  { id: 'cross', kind: 'cross', from: 1, to: 2, side: -1, ahead: 10 },
  { id: 'glimpse', kind: 'peek', from: 3, to: 4, side: 1, ahead: 8 },
];

/**
 * The points the snake's path goes through, from the hiding place behind the big tree to the end
 * of the forest. The path passes each stop above; CatmullRomCurve3 makes a smooth curve through them.
 */
export const PATH_POINTS = [
  [7.5, 6.5],
  [4.2, 4.4],
  [1.5, 1.0],
  [-1.5, -3.5],
  [-3.2, -7],
  [-2.4, -12],
  [0, -16.5],
  [2.4, -20],
  [3.2, -23],
  [2.2, -28],
  [-0.5, -32.5],
  [-2.6, -36],
  [-3.2, -39],
  [-2.2, -44],
  [0, -48.5],
  [2.4, -53],
  [3.4, -57],
  [2.4, -62.5],
  [0, -67],
  [-2.4, -71],
  [-3, -74],
  [-2.2, -79.5],
  [0.2, -84],
  [2.4, -88],
  [3, -91],
  [2, -97],
  [0, -106],
];

/** Where the snake waits at the start, peeking out from behind the big tree (the second path point). */
export const PEEK_POINT = PATH_POINTS[1];
/** The big tree the snake hides behind before the intro. */
export const HERO_TREE = [9.2, 8.2];
/** Where the stream crosses the path (a little wooden bridge stands there). */
export const BRIDGE_POINT = [0, -48.5];

/**
 * The scroll story, in "units" where 100 units are one screen height (100svh).
 * The page is made of steps: the hero (1 screen), the introduction with the capability index
 * (1.3 screens), how the journey works (1.3 screens), one step per place (1.6 screens each) and
 * the finale (1.4 screens). The scroll distance is the page height minus one screen.
 */
export const STEP = { intro: 100, statement: 110, capabilities: 130, journey: 130, chapter: 160, finale: 140 };
/** The story time when the first place step starts (after the hero, the introduction, the capabilities and the journey steps). */
export const PLACES_START = STEP.intro + STEP.statement + STEP.capabilities + STEP.journey;
/** The whole story length in units: the scroll distance of the journey section. */
export const STORY_LENGTH = PLACES_START + CHAPTERS.length * STEP.chapter + STEP.finale - 100;

/**
 * The story time when place "index" is fully shown: its panel sits in the middle of the screen.
 * The panel is in the middle of its step (80 units in), and the screen middle is 50 units down.
 */
export function revealTime(index) {
  return PLACES_START + STEP.chapter * index + STEP.chapter / 2 - 50;
}

/** The place whose panel is nearest the middle of the screen at story time t, or -1 (intro or finale). */
export function chapterAt(time) {
  // Before the snake reaches the first place, the intro is on screen.
  if (time < revealTime(0) - 70) return -1;
  // After the last place, the finale is on screen.
  if (time > revealTime(CHAPTERS.length - 1) + 80) return -1;
  // Otherwise the nearest place.
  let best = 0;
  CHAPTERS.forEach((_, index) => {
    if (Math.abs(time - revealTime(index)) < Math.abs(time - revealTime(best))) best = index;
  });
  return best;
}

/**
 * Where a place's panel button goes, for this user. Every link opens a real page of the app.
 * A visitor who is not logged in goes to the login page (RequireAuth would send them there anyway).
 */
export function chapterLink(chapter, user) {
  // Not logged in: the login page, which sends them on after login.
  if (!user) return { to: '/login', label: 'Log in to see it' };
  const staff = [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER].includes(user.role);
  // The links of the places, by place id and role (each page is one the role may open).
  switch (chapter.id) {
    case 'paths':
      return staff ? { to: '/workspace/paths', label: 'Open learning paths' } : { to: '/path', label: 'Open my learning path' };
    case 'assessments':
      return staff ? { to: '/workspace/reviews', label: 'Open reviews' } : { to: '/courses', label: 'Open my courses' };
    case 'builder':
      return [ROLES.TRAINER, ROLES.ADMIN].includes(user.role) ? { to: '/workspace/builder', label: 'Open the course builder' } : { to: '/courses', label: 'Open my courses' };
    case 'trainer':
      // The admin and the manager open the trainers page (trainers = admin and manager); a trainer opens their trainees.
      if ([ROLES.ADMIN, ROLES.MANAGER].includes(user.role)) return { to: '/workspace/trainers', label: 'Open trainers' };
      return staff ? { to: '/workspace/trainees', label: 'Open my trainees' } : { to: '/resources', label: 'Open my resources' };
    case 'progress':
      return staff ? { to: '/workspace/reports', label: 'Open reports' } : { to: '/profile', label: 'Open my progress' };
    case 'admin':
      // Only the admin has the admin pages; other roles go to their own home page.
      return user.role === ROLES.ADMIN ? { to: '/workspace/users', label: 'Open user management' } : { to: homePathOf(user), label: 'Open my home page' };
    default:
      return { to: homePathOf(user), label: 'Open my home page' };
  }
}
