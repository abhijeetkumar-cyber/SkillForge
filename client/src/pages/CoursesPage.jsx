// useState remembers the chosen filter.
import { useState } from 'react';
// useQuery loads the course catalogue.
import { useQuery } from '@tanstack/react-query';
// Icons.
import { ArrowRight, BookOpen, Route } from 'lucide-react';
// The course parts: the card and the topic look.
import CourseCard from '@/components/courses/CourseCard';
import { topicLook } from '@/components/courses/topicLooks';
// Link opens the trainee's learning path.
import { Link } from 'react-router';
// ROLES, to show the path link to trainees.
import { ROLES } from '@/constants/roles';
// The page title over the forest, and the scroll entrance of the topic groups.
import GroveHeader from '@/components/grove/GroveHeader';
import Reveal from '@/components/grove/Reveal';
// UI kit parts.
import { Alert, Button, EmptyState, Spinner, Tabs, buttonClasses } from '@/components/ui';
// The topics, in their order.
import { RESOURCE_TOPICS } from '@/constants/resources';
// The login session (trainees get the path link).
import { useAuth } from '@/hooks/useAuth';
// Glide the forest camera to the courses' place.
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
  { id: 'locked', label: 'Browse only', test: (course) => course.pathStatus === 'locked' },
];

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
          <Reveal as="section" key={topic.id} aria-labelledby={`topic-${topic.id}`}>
            {/* The topic name: a gold icon, the serif name and the count, over a thin line. */}
            <h3 id={`topic-${topic.id}`} className="mb-4 flex items-center gap-2.5 border-b border-line pb-2 text-xl">
              <Icon className="size-4 text-gold-700" aria-hidden="true" />
              {topic.label}
              <span className="font-sans text-sm text-slate-500">{items.length}</span>
            </h3>
            {/* grid-cols-1 on phones: the cards truncate text, so the column must be able to narrow. */}
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((course) => (
                <li key={course.id}>
                  <CourseCard course={course} />
                </li>
              ))}
            </ul>
          </Reveal>
        );
      })}
    </div>
  );
}

/**
 * /courses: every published course, by topic, with filters (all, mine, to do, completed, browse only).
 * Trainees get a link to their learning path (their assigned courses in order) at the top. Each card
 * opens the course page. Staff see the same list for their own training, with no 3D and no motion.
 */
export default function CoursesPage() {
  useWorldStation('courses');
  const { user } = useAuth();
  const [filter, setFilter] = useState('all');
  const query = useQuery({ queryKey: queryKeys.courseCatalog, queryFn: getCourseCatalog });
  const data = query.data;

  return (
    <div className="world-page container-page pt-6 lg:pt-10">
      <title>Courses | SkillForge</title>

      <GroveHeader
        eyebrow="Courses"
        title="Every course, in one place"
        description="Your assigned courses and the full catalogue, by topic. Open a course to see its modules, its trainer and your progress."
      >
        {data && (
          // The numbers in a quiet line on the forest: gold marks the completed count.
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ivory-50/75" aria-label="Course numbers">
            <li><span className="font-serif text-2xl text-gold-200 tabular-nums">{data.summary.completed}</span> completed</li>
            <li><span className="font-serif text-2xl text-ivory-50 tabular-nums">{data.summary.inProgress}</span> in progress</li>
            <li><span className="font-serif text-2xl text-ivory-50 tabular-nums">{data.summary.enrolled}</span> enrolled</li>
            <li><span className="font-serif text-2xl text-ivory-50 tabular-nums">{data.summary.total - data.summary.enrolled}</span> to browse</li>
          </ul>
        )}
      </GroveHeader>

      {query.isPending && (
        <div className="toon-panel mt-8 grid place-items-center py-16">
          <Spinner size="lg" label="Loading the courses" />
        </div>
      )}

      {query.isError && (
        <div className="toon-panel mt-8 flex flex-col gap-3 p-5">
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
          {/* Trainees: their assigned courses are on the learning path (the directory below lists the whole catalogue). */}
          {user?.role === ROLES.EMPLOYEE && (
            <Reveal as="section" className="mt-8 flex flex-col gap-4 rounded-3xl border border-gold-500/25 bg-forest-900 p-5 text-ivory-50 sm:flex-row sm:items-center sm:p-6" aria-labelledby="world-path-title">
              <span className="grid size-12 shrink-0 place-items-center rounded-full border border-gold-500/40 text-gold-200" aria-hidden="true">
                <Route className="size-5" />
              </span>
              <div className="flex-1">
                <h2 id="world-path-title" className="text-2xl text-ivory-50">My learning path</h2>
                <p className="mt-1 text-sm text-ivory-50/70">Your assigned courses in order, from the first at the top to the last at the bottom. Finish one to open the next.</p>
              </div>
              <Link to="/path" className={buttonClasses({ variant: 'game' })}>Open my path <ArrowRight className="size-4" aria-hidden="true" /></Link>
            </Reveal>
          )}

          {/* The directory. */}
          <section className="toon-panel mt-6 p-5 sm:p-7" aria-labelledby="directory-title">
            <p className="grove-eyebrow">Catalogue</p>
            <h2 id="directory-title" className="mt-1 mb-5 text-2xl">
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
