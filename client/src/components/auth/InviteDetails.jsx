// Shared UI building block: the cartoon box with an ink border (Card).
import { Card } from '@/components/ui';
// The readable name of each role, like "Employee".
import { ROLE_LABELS } from '@/constants/roles';
// cn joins CSS class names and skips empty ones.
import { cn } from '@/lib/cn';

/**
 * What the admin set up for the new account. The person cannot change these
 * values here; an admin changes them in user management (Step 12).
 */
// invite: the invite data from the API. className: extra CSS classes from the parent.
export default function InviteDetails({ invite, className }) {
  // The rows to show, as label and value pairs.
  // "?." stops safely when department or invitedBy is missing.
  // "??" gives a fallback text when the value is missing.
  const details = [
    { label: 'Email', value: invite.email },
    { label: 'Job title', value: invite.jobTitle },
    { label: 'Department', value: invite.department?.name ?? 'Not set' },
    { label: 'Invited by', value: invite.invitedBy?.name ?? 'Your admin' },
  ];

  // A Card rendered as a <section> element. aria-labelledby names it after the heading.
  // The sand background makes it look like a ticket on the paper panel; a smaller base shadow keeps it low.
  // cn() adds the parent's classes after these.
  return (
    <Card
      as="section"
      padding="sm"
      aria-labelledby="invite-details-heading"
      className={cn('bg-sand-100 shadow-[0_3px_0_0_var(--color-ink)]', className)}
    >
      {/* The header row: the title on the left, the role badge on the right. */}
      <div className="flex items-center justify-between gap-3">
        {/* The rounded display font and ink colour come from index.css. */}
        <h2 id="invite-details-heading" className="text-base font-semibold">
          Your account
        </h2>
        {/* The role of the new account, as a sun-yellow sticker tag. */}
        <span className="toon-tag bg-sun-300">{ROLE_LABELS[invite.role]}</span>
      </div>
      {/* A description list (dl): pairs of a term (dt) and its value (dd). */}
      {/* On wider screens it becomes a 2-column grid: labels left, values right. */}
      <dl className="mt-3 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
        {/* One row per detail. The label text is unique, so it works as the key. */}
        {/* "contents" makes the wrapper div ignored by the grid, so dt and dd become grid cells. */}
        {details.map(({ label, value }) => (
          <div key={label} className="contents">
            {/* slate-600 keeps small text above 4.5:1 contrast on the sand background. */}
            <dt className="text-slate-600">{label}</dt>
            {/* break-words lets a long email wrap instead of overflowing. */}
            <dd className="font-medium break-words text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
