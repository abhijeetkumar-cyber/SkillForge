// useState remembers the chosen filter.
import { useState } from 'react';
// useQuery loads the course catalogue.
import { useQuery } from '@tanstack/react-query';
// Icons.
import { BookOpen, Compass } from 'lucide-react';
// The course parts: the island card and the topic look.
import CourseCard from '@/components/courses/CourseCard';
import { topicLook } from '@/components/courses/topicLooks';
// The 3D pathway.
import CoursePathway from '@/components/pathway/CoursePathway';
// The title sign.
import WorldSignboard from '@/components/world/WorldSignboard';
// UI kit parts.
import { Alert, Button, EmptyState, Spinner, Tabs } from '@/components/ui';
// The topics, in their order.
import { RESOURCE_TOPICS } from '@/constants/resources';
// The login session (the user id keeps each person's celebrations apart).
import { useAuth } from '@/hooks/useAuth';
// Fly the world camera to the course island.
import useWorldStation from '@/hooks/useWorldStation';
// The cache keys.
import { queryKeys } from '@/lib/queryClient';
// The catalogue request.
import { getCourseCatalog } from '@/services/courseService';

// The filters over the directory. test() gets a course and says if it belongs.
const FILTERS = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'mine', label: 'My courses', test: (course) => Boolean(course.enrollment) },
  { id: 'open', label: 'To do', test: (course) => course.pathStatus === 'current' || course.pathStatus === 'upcoming' },
  { id: 'done', label: 'Completed', test: (course) => course.pathStatus === 'completed' },
  { id: 'locked', label: 'Not enrolled', test: (course) => course.pathStatus === 'locked' },
];

/** A course as a checkpoint of the pathway. Locked courses show as gates. */
function toCheckpoint(course) {
  let subtitle = `${course.lessonCount} activities · ${course.durationMinutes} min`;
  if (course.pathStatus === 'completed') subtitle = 'Completed';
  else if (course.enrollment) subtitle = `${course.enrollment.progressPercent}% · ${course.lessonCount} activities`;
  return { id: course.id, title: course.title, subtitle, status: course.pathStatus, to: `/courses/${course.id}` };
}

/** The directory of the filtered courses, grouped by topic. */
function CourseDirectory({ courses }) {
  // One group per topic that has courses, in the topic order.
  const groups = RESOURCE_TOPICS.map((topic) => ({ topic, items: courses.filter((course) => course.categoryId === topic.id) })).filter(
    (group) => group.items.length > 0,
  );
  if (groups.length === 0) {
    return <EmptyState icon={BookOpen} title="No courses here" description="Pick another filter to see more courses." headingLevel={3} />;
  }
  return (
    <div className="flex flex-col gap-8">
      {groups.map(({ topic, items }) => {
        const Icon = topicLook(topic.id).icon;
        return (
          <section key={topic.id} aria-labelledby={`topic-${topic.id}`}>
            {/* The topic name on a small wooden plank. */}
            <h3 id={`topic-${topic.id}`} className="toon-sign mb-4 inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-lg text-paper">
              <Icon className="size-4" aria-hidden="true" />
              {topic.label}
              <span className="text-sm font-medium text-sand-100">· {items.length}</span>
            </h3>
            {/* grid-cols-1 on phones: the cards truncate text, so the column must be able to narrow. */}
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((course) => (
                <li key={course.id}>
                  <CourseCard course={course} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/**
 * /courses: the course world. Every course is a checkpoint on one long 3D path, in the order of
 * the learner's journey: finished courses behind the snake, the current one under its head, the
 * queue ahead, and courses the learner is not enrolled in behind gates. Under it, a directory of
 * every course by topic. Each checkpoint and card opens the course page.
 */
export default function CoursesPage() {
  useWorldStation('courses');
  const { user } = useAuth();
  const [filter, setFilter] = useState('all');
  const query = useQuery({ queryKey: queryKeys.courseCatalog, queryFn: getCourseCatalog });
  const data = query.data;

  return (
    <div className="world-page container-page pt-8">
      <title>Courses | SkillForge</title>

      <WorldSignboard
        icon={Compass}
        eyebrow="Course world"
        title="Every course is a stop on your path"
        description="Finished courses sit behind your snake, your current course is under its head, and the rest wait ahead. Courses you are not enrolled in stay behind gates."
      >
        {data && (
          <ul className="flex flex-wrap gap-2" aria-label="Course numbers">
            <li className="toon-tag bg-grass-300">{data.summary.completed} completed</li>
            <li className="toon-tag bg-sun-300">{data.summary.inProgress} in progress</li>
            <li className="toon-tag">{data.summary.enrolled} enrolled</li>
            <li className="toon-tag bg-slate-200">{data.summary.total - data.summary.enrolled} not enrolled</li>
          </ul>
        )}
      </WorldSignboard>

      {query.isPending && (
        <div className="toon-panel mt-6 grid place-items-center py-16">
          <Spinner size="lg" label="Loading the courses" />
        </div>
      )}

      {query.isError && (
        <div className="toon-panel mt-6 flex flex-col gap-3 p-5">
          <Alert variant="error" title="The courses could not load">
            {query.error.message}
          </Alert>
          <Button variant="outline" onClick={() => query.refetch()} className="self-start">
            Try again
          </Button>
        </div>
      )}

      {data && (
        <>
          {/* The pathway of every course. */}
          <section className="toon-panel mt-6 overflow-hidden bg-sky-100/90" aria-labelledby="world-path-title">
            <div className="px-5 pt-5">
              <h2 id="world-path-title" className="text-2xl font-bold">
                The course path
              </h2>
              <p className="text-sm text-slate-600">Select a checkpoint to open its course.</p>
            </div>
            <CoursePathway checkpoints={data.items.map(toCheckpoint)} storageKey={`${user?.id}.courses`} label="Every course on one path" />
          </section>

          {/* The directory. */}
          <section className="toon-panel mt-6 p-5" aria-labelledby="directory-title">
            <h2 id="directory-title" className="mb-4 text-2xl font-bold">
              Course directory
            </h2>
            <Tabs
              label="Filter courses"
              value={filter}
              onChange={setFilter}
              tabs={FILTERS.map((entry) => ({
                id: entry.id,
                label: entry.label,
                count: data.items.filter(entry.test).length,
                content: <CourseDirectory courses={data.items.filter(entry.test)} />,
              }))}
              panelClassName="pt-5"
            />
          </section>
        </>
      )}
    </div>
  );
}
