// The career tracks (the old career quest) and the course catalogue names.
import { careerTracks } from '@/data/careerTracks';
import { pathCourses } from '@/data/pathCourses';
// The track groups.
import { TRACK_CATEGORIES } from '@/constants/learningPaths';

/*
 * Learning path templates: a trainer starts a trainee's path from one of the 17 career tracks.
 * A track lists catalogue course names (pathCourses), most of which are not built yet. So each
 * template has two lists:
 *   courseIds:     the built courses in the library that fit the track (the compliance courses first);
 *   plannedTitles: the track's catalogue courses, as ideas for courses to create.
 */

// The four company courses every new person takes first.
const COMPLIANCE = ['crs_posh', 'crs_code_of_conduct', 'crs_security_awareness', 'crs_data_privacy'];

// The built courses that fit each track group, in a sensible order.
const BY_CATEGORY = {
  [TRACK_CATEGORIES.ENGINEERING]: ['crs_git_workflow', 'crs_react_fundamentals', 'crs_node_api', 'crs_ai_at_work'],
  [TRACK_CATEGORIES.DATA_AI]: ['crs_git_workflow', 'crs_ai_at_work', 'crs_excel_reporting'],
  [TRACK_CATEGORIES.CLOUD_QUALITY]: ['crs_git_workflow', 'crs_node_api', 'crs_ai_at_work'],
  [TRACK_CATEGORIES.DESIGN]: ['crs_react_fundamentals', 'crs_feedback', 'crs_ai_at_work'],
  [TRACK_CATEGORIES.BUSINESS]: ['crs_discovery_calls', 'crs_feedback', 'crs_first_team', 'crs_excel_reporting'],
  [TRACK_CATEGORIES.CORPORATE]: ['crs_excel_reporting', 'crs_feedback', 'crs_first_team'],
};

/** One template for each career track. */
export const pathTemplates = careerTracks.map((track) => ({
  id: track.id,
  name: track.name,
  summary: track.summary,
  courseIds: [...COMPLIANCE, ...(BY_CATEGORY[track.categoryId] ?? [])],
  // The names of the track's catalogue courses, level by level.
  plannedTitles: Object.values(track.stages)
    .flat()
    .map((id) => pathCourses.find((course) => course.id === id)?.title)
    .filter(Boolean),
}));
