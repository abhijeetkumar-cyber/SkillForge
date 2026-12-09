// One career track card.
import TrackCard from '@/components/path/TrackCard';
// UI kit: accessible tabs.
import { Tabs } from '@/components/ui';

/**
 * Every career track, in one tab per role group.
 * categories:    the role groups [{ id, label }].
 * tracks:        the track summaries.
 * myTrackId:     the learner's own track, or null.
 * activeTrackId: the track on the board now, or null.
 */
export default function TrackExplorer({ categories, tracks, myTrackId, activeTrackId }) {
  // Open the tab of the track on the board, else the first tab.
  const activeTrack = tracks.find((track) => track.id === activeTrackId);
  const defaultTab = activeTrack?.categoryId ?? categories[0]?.id;

  // One tab per role group. Each tab shows its tracks in a grid of cards.
  // The count bubble on each tab shows how many roles the group has.
  const tabs = categories.map((category) => {
    // The tracks of this group.
    const categoryTracks = tracks.filter((track) => track.categoryId === category.id);
    return {
      id: category.id,
      label: category.label,
      count: categoryTracks.length,
      content: (
        // 1 column on phones, 2 from 640px, 3 from 1024px.
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categoryTracks.map((track) => (
            <li key={track.id}>
              <TrackCard track={track} isMine={track.id === myTrackId} isActive={track.id === activeTrackId} />
            </li>
          ))}
        </ul>
      ),
    };
  });

  // key resets the chosen tab when the track on the board changes.
  return <Tabs key={defaultTab} label="Role groups" tabs={tabs} defaultValue={defaultTab} />;
}
