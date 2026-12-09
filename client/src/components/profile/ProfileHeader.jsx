// Link is a router link: it changes the page without a full page reload.
import { Link } from 'react-router';
// Icons from the lucide-react icon set: one for each detail line, and a house for the signboard.
import { Briefcase, Building2, CalendarDays, House, Mail, UserRound } from 'lucide-react';
// Shared UI building block: a round picture.
import { Avatar } from '@/components/ui';
// The wooden signboard of the world pages. It renders the page <h1>.
import WorldSignboard from '@/components/world/WorldSignboard';
// The readable name of each role.
import { ROLE_LABELS } from '@/constants/roles';
// A date helper that gives a date like "5 Mar 2026".
import { formatDate } from '@/lib/dates';

/** One line of the details list: an icon, a label for screen readers, a value. */
// "icon: Icon" renames the prop to Icon. A capital letter lets JSX use it as a component: <Icon />.
// children: whatever is placed between <Detail> and </Detail>.
function Detail({ icon: Icon, label, children }) {
  // A row with the icon and the value. min-w-0 lets long values be cut with "…".
  return (
    <div className="flex min-w-0 items-center gap-2">
      {/* The term (dt): the icon for sighted people, the label text for screen readers. */}
      {/* The icon is warm wood brown, like the house around it. */}
      <dt className="shrink-0">
        <Icon className="size-4 text-wood-500" aria-hidden="true" />
        {/* sr-only hides the text on screen, but screen readers still read it. */}
        <span className="sr-only">{label}</span>
      </dt>
      {/* The value (dd). truncate cuts long text on one line. */}
      <dd className="min-w-0 truncate">{children}</dd>
    </div>
  );
}

/**
 * Name, job and contact details at the top of a profile, drawn as the person's cottage:
 * a wooden signboard with the name, and a paper "house" panel with a framed portrait and the details.
 */
// user: the person whose profile this is.
// permissions: what the viewer may do, like isOwnProfile and canViewManagerProfile.
export default function ProfileHeader({ user, permissions }) {
  // The first word of the name, for the line under the title.
  const firstName = user.name.split(' ')[0];

  // A <section> named after the h1 (aria-labelledby). The h1 is inside the signboard;
  // the span with id="profile-name" sits inside that h1, so it still names the section.
  return (
    <section aria-labelledby="profile-name" className="grid grid-cols-1">
      {/* The signboard: the name as the page heading, the role and "You" as stickers on the right. */}
      <WorldSignboard
        eyebrow={permissions.isOwnProfile ? 'Your cottage' : 'Trainee cottage'}
        title={<span id="profile-name">{user.name}</span>}
        description={
          permissions.isOwnProfile
            ? 'Your training, progress and certificates in one place.'
            : `${firstName}’s training, progress and certificates.`
        }
        icon={House}
        actions={
          <>
            {/* The role as a sunny sticker (ink text on light gold). */}
            <span className="toon-tag bg-sun-300 text-sm">{ROLE_LABELS[user.role]}</span>
            {/* Shown only when the viewer looks at their own profile. */}
            {permissions.isOwnProfile && <span className="toon-tag bg-grass-300 text-sm">You</span>}
          </>
        }
      />

      {/* The house: a paper panel under the signboard. Stacked on phones, side by side from "sm". */}
      <div className="toon-panel flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
        {/* The portrait frame: a wooden frame with an ink outline and a small ink base. */}
        {/* w-fit keeps it as small as the picture on phones. */}
        <div className="w-fit shrink-0 rounded-[1.25rem] border-[3px] border-ink bg-wood-300 p-2 shadow-[0_3px_0_0_var(--color-ink)]">
          {/* A large avatar. decorative: screen readers skip it, because the name is in the heading. */}
          {/* size-20 and text-2xl make it a little larger than the "xl" size. */}
          <Avatar src={user.avatarUrl} name={user.name} size="xl" decorative className="size-20 text-2xl" />
        </div>

        {/* A description list of details. Two columns from the "sm" screen size. */}
        {/* flex-1 lets it take the rest of the width; min-w-0 lets long values be cut. */}
        <dl className="grid min-w-0 flex-1 grid-cols-1 gap-x-6 gap-y-2.5 text-sm text-slate-700 sm:grid-cols-2">
          {/* The job title. */}
          <Detail icon={Briefcase} label="Job title">
            {user.jobTitle}
          </Detail>
          {/* The department, or a fallback text when there is none. */}
          <Detail icon={Building2} label="Department">
            {user.department?.name ?? 'No department'}
          </Detail>
          {/* The email as a "mailto:" link, which opens the email app. */}
          <Detail icon={Mail} label="Email">
            <a href={`mailto:${user.email}`} className="focus-ring rounded hover:text-wood-700">
              {user.email}
            </a>
          </Detail>
          {/* The manager. Only one of the three lines below shows something. */}
          <Detail icon={UserRound} label="Manager">
            {/* 1. No manager: show a fallback text. */}
            {!user.manager && 'No manager'}
            {/* 2. A manager whose profile the viewer may open: show a link, underlined in wood brown. */}
            {user.manager && permissions.canViewManagerProfile && (
              <Link
                to={`/people/${user.manager.id}`}
                className="focus-ring rounded font-semibold text-ink underline decoration-wood-500 decoration-2 underline-offset-2 hover:text-wood-700"
              >
                {user.manager.name}
              </Link>
            )}
            {/* 3. A manager whose profile the viewer may not open: show only the name. */}
            {user.manager && !permissions.canViewManagerProfile && user.manager.name}
          </Detail>
          {/* The date the account was created. */}
          <Detail icon={CalendarDays} label="Joined">
            Joined {formatDate(user.createdAt)}
          </Detail>
        </dl>
      </div>
    </section>
  );
}
