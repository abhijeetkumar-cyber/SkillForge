// Link changes the URL without a full page reload.
import { Link } from 'react-router';
// useQuery loads server data and keeps it in the TanStack Query cache.
import { useQuery } from '@tanstack/react-query';
// A "users" icon from lucide-react, used in the signboard and the empty state.
import { Users } from 'lucide-react';
// PersonCard shows one person with their training summary.
import PersonCard from '@/components/profile/PersonCard';
// UI kit parts: alert box, button, empty state, spinner, and the button class helper.
import { Alert, Button, EmptyState, Spinner, buttonClasses } from '@/components/ui';
// The wooden signboard that holds the page title, like the sign at the village gate.
import WorldSignboard from '@/components/world/WorldSignboard';
// ROLES holds the role names (ADMIN, MANAGER and others), so we never type them as strings.
import { ROLES } from '@/constants/roles';
// useAuth gives the logged-in user.
import { useAuth } from '@/hooks/useAuth';
// useWorldStation flies the 3D world camera to this page's island (the village of houses).
import useWorldStation from '@/hooks/useWorldStation';
// queryKeys holds the cache keys, so every component uses the same key for the same data.
import { queryKeys } from '@/lib/queryClient';
// listPeople loads the people list (mock of GET /api/users).
import { listPeople } from '@/services/profileService';

/** /people: an admin sees everyone; a manager sees their team. */
export default function PeoplePage() {
  // The logged-in user. This page is inside RequireAuth, so user is never null here.
  const { user } = useAuth();
  // Fly the world camera to the village island behind this page.
  useWorldStation('people');
  // useQuery calls listPeople and stores the answer under the key queryKeys.people.
  // It returns an object with data, error, isPending, isError, isSuccess and refetch().
  const peopleQuery = useQuery({ queryKey: queryKeys.people, queryFn: listPeople });

  // true when the logged-in user is an admin.
  const isAdmin = user.role === ROLES.ADMIN;
  // The page heading depends on the role.
  const heading = isAdmin ? 'People' : 'My team';
  // The list of people, or an empty list while data is not loaded yet.
  const items = peopleQuery.data?.items ?? [];
  // How many people have at least one overdue training. filter() keeps only those people.
  const overdueCount = items.filter((person) => person.summary.overdue > 0).length;

  // world-page (index.css) lets the 3D world show around the page; container-page centers the
  // content and adds side padding. The page paints no background of its own, so the sky stays.
  return (
    <div className="world-page container-page pt-8">
      {/* The browser tab text. A template string makes it one text value, for example "People | SkillForge". */}
      <title>{`${heading} | SkillForge`}</title>

      {/* The page heading (h1) on a wooden signboard, with a description that depends on the role. */}
      <WorldSignboard
        eyebrow="Village directory"
        title={heading}
        description={
          isAdmin
            ? 'Training progress for everyone in the company. Open a profile to see each course.'
            : 'Training progress for the people who report to you. Open a profile to see each course.'
        }
        icon={Users}
      />

      {/* The content area: a big grassy panel, like the village green with the name boards on it. */}
      {/* bg-grass-100 is a plain utility, so it wins over the paper colour of toon-panel. */}
      {/* Only one of the four states below shows at a time. */}
      <div className="toon-panel mt-6 bg-grass-100 p-4 sm:p-6">
        {/* State 1: loading. isPending is true until the first answer comes. */}
        {peopleQuery.isPending && (
          <div className="grid place-items-center py-16">
            <Spinner size="lg" label="Loading people" />
          </div>
        )}

        {/* State 2: the request failed. The title depends on the HTTP-style status code. */}
        {/* 403 means "forbidden": this user may not see the list. */}
        {peopleQuery.isError && (
          <Alert variant="error" title={peopleQuery.error.status === 403 ? 'You cannot see this page' : 'The list could not be loaded'}>
            {/* The error message from the service. */}
            <p>{peopleQuery.error.message}</p>
            {/* 403: offer a link to the user's own profile. */}
            {peopleQuery.error.status === 403 && (
              <Link to="/profile" className={buttonClasses({ variant: 'outline', size: 'sm', className: 'mt-3' })}>
                Go to my profile
              </Link>
            )}
            {/* 401 means "not logged in" (the session ended): offer a link to log in. */}
            {peopleQuery.error.status === 401 && (
              <Link to="/login" className={buttonClasses({ variant: 'outline', size: 'sm', className: 'mt-3' })}>
                Log in again
              </Link>
            )}
            {/* A server error (500 or more) or no status (a network problem): */}
            {/* offer "Try again", which runs the query again with refetch(). */}
            {peopleQuery.error.status >= 500 || !peopleQuery.error.status ? (
              <Button size="sm" variant="outline" className="mt-3" onClick={() => peopleQuery.refetch()}>
                Try again
              </Button>
            ) : null}
          </Alert>
        )}

        {/* State 3: the request worked, but the list is empty. The text depends on the role. */}
        {peopleQuery.isSuccess && items.length === 0 && (
          <EmptyState
            icon={Users}
            title={isAdmin ? 'No people yet' : 'Nobody reports to you yet'}
            description={isAdmin ? 'Invite the first employees.' : 'People show here when an admin sets you as their manager.'}
          />
        )}

        {/* State 4: the request worked and there are people to show. */}
        {peopleQuery.isSuccess && items.length > 0 && (
          <>
            {/* A count line, for example "3 people · 1 with overdue training". */}
            {/* The ternary picks "person" for 1 and "people" for other numbers. */}
            {/* toon-tag draws it as a small paper sticker; w-fit keeps it as wide as its text. */}
            <p className="toon-tag w-fit text-sm">
              {items.length} {items.length === 1 ? 'person' : 'people'} · {overdueCount} with overdue training
            </p>
            {/* A grid of cards: 1 column on phones, 2 from 640px, 3 from 1024px. */}
            <ul className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {/* One list item per person. key={person.id} helps React track each item. */}
              {items.map((person) => (
                <li key={person.id}>
                  <PersonCard person={person} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
