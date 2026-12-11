// Link is a router link: it changes the page without a full page reload.
import { Link } from 'react-router';
// Icons from the lucide-react icon set: one for each detail line.
import { Briefcase, Building2, CalendarDays, GraduationCap, Mail, UserRound } from 'lucide-react';
// Shared UI building block: a round picture.
import { Avatar } from '@/components/ui';
// The page title over the forest. It renders the page <h1>.
import GroveHeader from '@/components/grove/GroveHeader';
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
      {/* The icon is gold, like the small accents of the landing page. */}
      <dt className="shrink-0">
        <Icon className="size-4 text-gold-700" aria-hidden="true" />
        {/* sr-only hides the text on screen, but screen readers still read it. */}
        <span className="sr-only">{label}</span>
      </dt>
      {/* The value (dd). truncate cuts long text on one line. */}
      <dd className="min-w-0 truncate">{children}</dd>
    </div>
  );
}

/**
 * Name, job and contact details at the top of a profile: the name as the page title over the forest,
 * then an ivory panel with the portrait in a thin gold frame and the details.
 */
// user: the person whose profile this is.
// permissions: what the viewer may do, like isOwnProfile and canViewManagerProfile.
export default function ProfileHeader({ user, permissions }) {
  // The first word of the name, for the line under the title.
  const firstName = user.name.split(' ')[0];

  // A <section> named after the h1 (aria-labelledby). The h1 is inside the page title;
  // the span with id="profile-name" sits inside that h1, so it still names the section.
  return (
    <section aria-labelledby="profile-name" className="grid grid-cols-1">
      {/* The page title: the name as the page heading, the role and "You" as labels on the right. */}
      <GroveHeader
        eyebrow={permissions.isOwnProfile ? 'My profile' : 'Trainee profile'}
        title={<span id="profile-name">{user.name}</span>}
        description={
          permissions.isOwnProfile
            ? 'Your training, progress and certificates in one place.'
            : `${firstName}’s training, progress and certificates.`
        }
        actions={
          <>
            {/* The role as a soft gold label (deep green text). */}
            <span className="toon-tag border-gold-500/40 bg-gold-200 text-sm text-forest-950">{ROLE_LABELS[user.role]}</span>
            {/* Shown only when the viewer looks at their own profile: a hairline label on the forest. */}
            {permissions.isOwnProfile && <span className="toon-tag border-white/25 bg-transparent text-sm text-ivory-50">You</span>}
          </>
        }
      />

      {/* The details: an ivory panel under the title. Stacked on phones, side by side from "sm". */}
      <div className="toon-panel mt-8 flex flex-col gap-6 p-5 sm:flex-row sm:items-center sm:p-7">
        {/* The portrait frame: a thin gold circle around the picture. */}
        {/* w-fit keeps it as small as the picture on phones. */}
        <div className="w-fit shrink-0 rounded-full border border-gold-500/60 p-1.5">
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
            <a href={`mailto:${user.email}`} className="focus-ring rounded hover:text-forest-700">
              {user.email}
            </a>
          </Detail>
          {/* The manager. Only one of the three lines below shows something. */}
          <Detail icon={UserRound} label="Manager">
            {/* 1. No manager: show a fallback text. */}
            {!user.manager && 'No manager'}
            {/* 2. A manager whose profile the viewer may open: show a link, underlined in gold. */}
            {user.manager && permissions.canViewManagerProfile && (
              <Link
                to={`/people/${user.manager.id}`}
                className="focus-ring rounded font-medium text-forest-900 underline decoration-gold-500 decoration-1 underline-offset-4 hover:text-forest-700"
              >
                {user.manager.name}
              </Link>
            )}
            {/* 3. A manager whose profile the viewer may not open: show only the name. */}
            {user.manager && !permissions.canViewManagerProfile && user.manager.name}
          </Detail>
          {/* The trainer, only for a trainee who has one (the manager picks the trainer). */}
          {user.trainer && (
            <Detail icon={GraduationCap} label="Trainer">
              {user.trainer.name}
            </Detail>
          )}
          {/* The date the account was created. */}
          <Detail icon={CalendarDays} label="Joined">
            Joined {formatDate(user.createdAt)}
          </Detail>
        </dl>
      </div>
    </section>
  );
}
