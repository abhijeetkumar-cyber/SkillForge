// Link changes the URL without a full page reload. useParams reads URL parameters such as :userId.
import { Link, useParams } from 'react-router';
// useQuery loads server data and keeps it in the TanStack Query cache.
import { useQuery } from '@tanstack/react-query';
// Icons from lucide-react: back arrow, award, check mark, to-do list, and "user not found".
import { ArrowLeft, Award, CheckCircle2, ListTodo, UserX } from 'lucide-react';
// CertificateItem shows one certificate.
import CertificateItem from '@/components/profile/CertificateItem';
// EnrollmentItem shows one assigned course with its status and progress.
import EnrollmentItem from '@/components/profile/EnrollmentItem';
// ProfileHeader shows the person's avatar, name, job title and role.
import ProfileHeader from '@/components/profile/ProfileHeader';
// TrainingSummary shows the training numbers (for example overdue and completed).
import TrainingSummary from '@/components/profile/TrainingSummary';
// UI kit parts: alert box, button, empty state, spinner, tabs, and the button class helper.
import { Alert, Button, EmptyState, Spinner, Tabs, buttonClasses } from '@/components/ui';
// ROLES holds the role names, so we never type them as strings.
import { ROLES } from '@/constants/roles';
// ENROLLMENT_STATUS holds the status names of an enrollment (for example COMPLETED).
import { ENROLLMENT_STATUS } from '@/constants/training';
// useAuth gives the logged-in user.
import { useAuth } from '@/hooks/useAuth';
// useWorldStation flies the 3D world camera to this page's island (the cosy cottage).
import useWorldStation from '@/hooks/useWorldStation';
// queryKeys holds the cache keys used by useQuery.
import { queryKeys } from '@/lib/queryClient';
// getUserProfile loads one profile (mock of GET /api/users/:id/profile).
import { getUserProfile } from '@/services/profileService';

/** A list of items, or an empty state when there are none. */
// items: the array to show. empty: the JSX to show when items is empty.
// renderItem: a function that gets one item and returns the JSX for it.
function ItemList({ items, empty, renderItem }) {
  // No items: show the empty state that the caller gave.
  if (items.length === 0) return empty;
  // Else show one <li> per item. renderItem decides what goes inside it.
  return (
    <ul className="grid grid-cols-1 gap-4">
      {items.map((item) => (
        <li key={item.id}>{renderItem(item)}</li>
      ))}
    </ul>
  );
}

/**
 * /profile             the logged-in person's own profile
 * /people/:userId      someone else's profile (their manager or an admin)
 */
export default function ProfilePage() {
  // The logged-in user. This page is inside RequireAuth, so user is never null here.
  const { user } = useAuth();
  // Fly the world camera to the cottage island behind this page. Hooks run before any early return.
  useWorldStation('profile');
  // Read :userId from the URL. On /profile there is no :userId, so the
  // default value "= user.id" gives the logged-in user's own id.
  const { userId = user.id } = useParams();

  // Load the profile. The key includes userId, so each person has their own cache entry.
  // queryFn is an arrow function, because getUserProfile needs the userId argument.
  const profileQuery = useQuery({ queryKey: queryKeys.profile(userId), queryFn: () => getUserProfile(userId) });
  // The loaded profile, or undefined while it is loading.
  const profile = profileQuery.data;

  // Admins and managers can open the People page.
  const canListPeople = user.role === ROLES.ADMIN || user.role === ROLES.MANAGER;
  // The name of the People page link for this role.
  const peopleLabel = user.role === ROLES.ADMIN ? 'People' : 'My team';
  // true when the URL points to the logged-in user (known before the data loads).
  const isOwn = userId === user.id;

  // Loading state: return early with a spinner. The code below runs only when not loading.
  // world-page lets the 3D world show around the page; the spinner sits on a paper panel.
  if (profileQuery.isPending) {
    return (
      <div className="world-page container-page pt-8">
        {/* React 19 moves this <title> into the page <head> (the browser tab text). */}
        <title>{isOwn ? 'My profile | SkillForge' : 'Profile | SkillForge'}</title>
        <div className="toon-panel grid place-items-center py-20">
          <Spinner size="lg" label="Loading the profile" />
        </div>
      </div>
    );
  }

  // Error state: return early with an error message.
  if (profileQuery.isError) {
    // Take the error object out of profileQuery.
    const { error } = profileQuery;
    return (
      <div className="world-page container-page pt-8">
        <title>Profile | SkillForge</title>
        {/* A paper panel holds the message, so it reads well over the 3D world. */}
        <div className="toon-panel p-3 sm:p-4">
          {/* 404 means the profile does not exist (or you may not see it): show an empty state. */}
          {/* headingLevel={1} makes its title the page <h1>. The action is a link back: */}
          {/* to the People page for admins and managers, else to your own profile. */}
          {/* Any other error: show a red alert box instead. */}
          {error.status === 404 ? (
            <EmptyState
              icon={UserX}
              headingLevel={1}
              title="Profile not found"
              description={error.message}
              action={
                <Link to={canListPeople ? '/people' : '/profile'} className={buttonClasses({ variant: 'outline' })}>
                  {canListPeople ? `Back to ${peopleLabel.toLowerCase()}` : 'Go to my profile'}
                </Link>
              }
            />
          ) : (
            <Alert variant="error" title="The profile could not be loaded">
              {/* The error message from the service. */}
              <p>{error.message}</p>
              {/* 401 means "not logged in": offer a login link. Else offer "Try again" (refetch runs the query again). */}
              {error.status === 401 ? (
                <Link to="/login" className={buttonClasses({ variant: 'outline', size: 'sm', className: 'mt-3' })}>
                  Log in again
                </Link>
              ) : (
                <Button size="sm" variant="outline" className="mt-3" onClick={() => profileQuery.refetch()}>
                  Try again
                </Button>
              )}
            </Alert>
          )}
        </div>
      </div>
    );
  }

  // From here the data is loaded, so profile is never undefined.
  // Split the enrollments into "not completed yet" and "completed".
  const toDo = profile.enrollments.filter((item) => item.status !== ENROLLMENT_STATUS.COMPLETED);
  const completed = profile.enrollments.filter((item) => item.status === ENROLLMENT_STATUS.COMPLETED);
  // The service tells us if this is the user's own profile (permissions flags come from the API).
  const isOwnProfile = profile.permissions.isOwnProfile;
  // The first word of the person's name, used in texts such as "Meera's training".
  const firstName = profile.user.name.split(' ')[0];

  // The three tabs. Each tab has an id, a label, an icon, a count badge and its content (JSX).
  const tabs = [
    {
      id: 'to-do',
      label: 'To do',
      icon: ListTodo,
      count: toDo.length,
      // The open training. The empty text depends on whose profile it is.
      content: (
        <ItemList
          items={toDo}
          renderItem={(item) => <EnrollmentItem enrollment={item} canOpen={isOwnProfile} />}
          empty={
            <EmptyState
              icon={CheckCircle2}
              title="All training is complete"
              description={isOwnProfile ? 'New assignments show here.' : `${firstName} has no open training.`}
            />
          }
        />
      ),
    },
    {
      id: 'completed',
      label: 'Completed',
      icon: CheckCircle2,
      count: completed.length,
      // The finished training, or an empty state.
      content: (
        <ItemList
          items={completed}
          renderItem={(item) => <EnrollmentItem enrollment={item} canOpen={isOwnProfile} />}
          empty={<EmptyState icon={ListTodo} title="No completed training yet" description="Finished courses show here." />}
        />
      ),
    },
    {
      id: 'certificates',
      label: 'Certificates',
      icon: Award,
      count: profile.certificates.length,
      // The certificates, shown with CertificateItem, or an empty state.
      content: (
        <ItemList
          items={profile.certificates}
          renderItem={(item) => <CertificateItem certificate={item} />}
          empty={<EmptyState icon={Award} title="No certificates yet" description="Each completed course gives a certificate." />}
        />
      ),
    },
  ];

  // Success state: the full profile page, like the person's cottage in the world.
  // world-page lets the 3D world show around the page. grid-cols-1 stops long text from overflowing on small screens.
  return (
    <div className="world-page container-page grid grid-cols-1 gap-6 pt-8">
      {/* Tab text: "My profile" for your own profile, else the person's name. */}
      <title>{isOwnProfile ? 'My profile | SkillForge' : `${profile.user.name} | SkillForge`}</title>

      {/* A "Back to people" link, only when you look at someone else and you can open the People page. */}
      {/* It looks like a small paper button (buttonClasses); w-fit makes it only as wide as its text. */}
      {!isOwnProfile && canListPeople && (
        <Link to="/people" className={buttonClasses({ variant: 'outline', size: 'sm', className: 'w-fit' })}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to {peopleLabel.toLowerCase()}
        </Link>
      )}

      {/* The person's details, and the permission flags that decide what the header may show. */}
      <ProfileHeader user={profile.user} permissions={profile.permissions} />
      {/* The training numbers. isOwnProfile changes the wording ("you" or the person). */}
      <TrainingSummary summary={profile.summary} isOwnProfile={isOwnProfile} />

      {/* The training section with the three tabs, on a big paper panel of the world. */}
      <section aria-labelledby="training-heading" className="toon-panel p-4 sm:p-6">
        {/* The heading: "My training" or, for example, "Meera's training". Headings use the ink colour. */}
        <h2 id="training-heading" className="text-xl font-semibold">
          {isOwnProfile ? 'My training' : `${firstName}’s training`}
        </h2>
        {/* key: a new person starts on the first tab again. */}
        {/* When key changes, React throws away the old Tabs and makes a new one, so its state resets. */}
        {/* label names the tab list for screen readers. */}
        <Tabs key={userId} className="mt-4" label="Training" tabs={tabs} />
      </section>
    </div>
  );
}
