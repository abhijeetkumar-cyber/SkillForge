// The italic of Fraunces, for the landing headlines only (main.jsx loads the upright serif for every page).
import '@fontsource-variable/fraunces/opsz-italic.css';
// The forest journey (the cinematic first part of the page) and the overview under it.
import ForestJourney from '@/components/forest/ForestJourney';
import PlatformOverview from '@/components/forest/PlatformOverview';
// The world station: "forest" tells the backdrop to make way for the landing forest (it has its own scene).
import useWorldStation from '@/hooks/useWorldStation';
// The login session: user is null when nobody is logged in.
import { useAuth } from '@/hooks/useAuth';
// The torch cursor of the landing page, and the check for a mouse or trackpad.
import TorchCursor from '@/components/cursor/TorchCursor';
import useFinePointer from '@/hooks/useFinePointer';

/**
 * "/": the landing page, an interactive, editorial introduction to SkillForge. The camera travels
 * through a deep green 3D forest; each place it reaches lights up and shows one real feature
 * (learning paths, checked learning, course builder, trainer management, progress tracking,
 * administration). A serpent shows only in a few short cameos. Before
 * the places: the introduction, the capabilities index and how the learning journey works; after
 * them: the final call, then the roles, topics and direct links. It shows inside PublicLayout with
 * the landing navbar and footer (LandingNav, LandingFooter).
 * See docs/workflows/forest-homepage.md for the storyboard.
 */
export default function HomePage() {
  // The forest has its own 3D scene; the backdrop shows a still night sky behind the page.
  useWorldStation('forest');
  // The logged-in user, or null. It picks which buttons the page shows.
  const { user } = useAuth();
  // The torch cursor only with a mouse or a trackpad; phones and tablets keep normal touch.
  const finePointer = useFinePointer();
  return (
    // lux: the landing look (serif headlines, ivory text) on a deep green ground.
    <div className="lux relative bg-pine-950">
      {/* React 19 moves this <title> into the page <head> (the browser tab text). */}
      <title>SkillForge | Training for every role in your company</title>
      {/* Only on this page: other pages never mount it, so they always have the normal cursor. */}
      {finePointer && <TorchCursor />}
      <ForestJourney user={user} />
      <PlatformOverview user={user} />
    </div>
  );
}
