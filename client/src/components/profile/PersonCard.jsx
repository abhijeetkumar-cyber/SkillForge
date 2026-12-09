// Link is a router link: it changes the page without a full page reload.
import { Link } from 'react-router';
// Shared UI building blocks: a round picture, a small label, a box with a border, and a progress bar.
import { Avatar, Badge, Card, ProgressBar } from '@/components/ui';
// The readable name of each role.
import { ROLE_LABELS } from '@/constants/roles';

/**
 * One person in the People list, drawn as a little name board of the village:
 * a sand coloured board with the avatar and name on top, and the training numbers under it.
 * The whole card opens their profile.
 */
// person: the person to show, with a training summary.
export default function PersonCard({ person }) {
  // Take the training summary out of the person object (destructuring).
  const { summary } = person;

  // A Card rendered as an <article>, with no inner padding. interactive adds the hover lift (card-lift).
  // relative: the stretched link below fills this box. h-full: all cards in a row get the same height.
  // overflow-hidden keeps the name board inside the rounded corners.
  return (
    <Card as="article" padding="none" interactive className="relative flex h-full flex-col overflow-hidden">
      {/* The name board: sand coloured with an ink line under it. Ink and dark text on it keep a high contrast. */}
      <div className="relative flex items-center gap-3 border-b-2 border-ink bg-sand-300 px-4 pt-5 pb-4">
        {/* Two nail heads in the top corners, like the signboards of the world. Decoration only. */}
        <span className="absolute top-2 left-2 size-1.5 rounded-full bg-wood-700" aria-hidden="true" />
        <span className="absolute top-2 right-2 size-1.5 rounded-full bg-wood-700" aria-hidden="true" />
        {/* decorative: screen readers skip the picture, because the name follows. */}
        <Avatar src={person.avatarUrl} name={person.name} size="lg" decorative />
        {/* min-w-0 lets long text be cut with "…" (truncate) instead of overflowing. */}
        <div className="min-w-0">
          <h3 className="truncate text-lg font-semibold text-ink">
            {/* "after:absolute after:inset-0" stretches the link over the whole card. */}
            {/* "to" is the profile address of this person, like /people/usr_employee_01. */}
            <Link
              to={`/people/${person.id}`}
              className="rounded after:absolute after:inset-0 hover:text-wood-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              {person.name}
            </Link>
          </h3>
          {/* Job title and department. "?." is safe when the person has no department. */}
          <p className="truncate text-sm font-medium text-slate-700">
            {person.jobTitle} · {person.department?.name}
          </p>
        </div>
      </div>

      {/* The lower part of the card, on paper. flex-1 lets it fill the rest of the card height. */}
      <div className="flex flex-1 flex-col gap-4 p-4">
        {/* Badges: the role, and either the number of overdue courses or "On track". */}
        <div className="flex flex-wrap gap-1.5">
          <Badge>{ROLE_LABELS[person.role]}</Badge>
          {/* A ternary: red badge when something is overdue, green badge otherwise. */}
          {summary.overdue > 0 ? (
            <Badge variant="danger" dot>
              {summary.overdue} overdue
            </Badge>
          ) : (
            <Badge variant="success" dot>
              On track
            </Badge>
          )}
        </div>

        {/* Two progress bars. mt-auto pushes them to the bottom of the card. */}
        <div className="mt-auto grid gap-3">
          {/* All courses: value is a percent, so no max is needed (the default max is 100). */}
          <ProgressBar
            size="sm"
            label={`${summary.completed} of ${summary.total} courses`}
            value={summary.completionPercent}
            showValue
          />
          {/* Mandatory courses: completed out of total. Green when all are done. */}
          <ProgressBar
            size="sm"
            variant={summary.mandatory.completed === summary.mandatory.total ? 'success' : 'brand'}
            label={`Mandatory: ${summary.mandatory.completed} of ${summary.mandatory.total}`}
            value={summary.mandatory.completed}
            max={summary.mandatory.total}
            showValue
          />
        </div>
      </div>
    </Card>
  );
}
