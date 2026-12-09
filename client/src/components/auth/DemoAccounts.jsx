// Link is a router link: it changes the page without a full page reload.
import { Link } from 'react-router';
// Icons from the lucide-react icon set: an envelope for the invite link, one icon per role,
// and a key for the heading.
import { BriefcaseBusiness, GraduationCap, KeyRound, MailCheck, ShieldCheck, UserRound } from 'lucide-react';
// The shared button component of this project.
import { Button } from '@/components/ui';
// ROLES: the list of user roles. ROLE_LABELS: the readable name of each role.
import { ROLES, ROLE_LABELS } from '@/constants/roles';
// The token of the demo invite in the mock data.
import { DEMO_INVITE_TOKEN } from '@/data/invites';
// The shared demo password and the list of mock users.
import { DEMO_PASSWORD, users } from '@/data/users';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

// One account for each role: the first user of that role in the mock data.
// Object.values(ROLES) gives an array of role values. map() turns each role into a user.
// This runs once, when the file loads, not on every render.
const DEMO_ACCOUNTS = Object.values(ROLES).map((role) => users.find((user) => user.role === role));

// The sticker look of each role button: an icon, a colour and a small tilt.
// The colours are light, so the ink text has strong contrast on all of them.
// The tilts take turns left and right, like stickers put on by hand.
// Hover makes the colour lighter (mouse devices only); the tilt stays, so nothing jumps.
const ROLE_STICKERS = {
  [ROLES.EMPLOYEE]: { icon: UserRound, className: 'bg-grass-300 hover:bg-grass-100 -rotate-2' },
  [ROLES.MANAGER]: { icon: BriefcaseBusiness, className: 'bg-sky-200 hover:bg-sky-100 rotate-1' },
  [ROLES.TRAINER]: { icon: GraduationCap, className: 'bg-sun-300 hover:bg-sun-200 -rotate-1' },
  [ROLES.ADMIN]: { icon: ShieldCheck, className: 'bg-wood-300 hover:bg-sand-300 rotate-2' },
};

/**
 * Phase 1 helper under the login form: one sticker button per demo account, and a
 * link to a demo invite. A button fills the form; it does not log in by itself.
 * It reads the mock data directly because it exists only while there is no
 * real backend. Real pages get data through src/services/.
 */
// onSelect: a function from the parent (LoginForm) that fills the form fields.
export default function DemoAccounts({ onSelect }) {
  // A sand-coloured box with a dashed ink border, like a sticker sheet.
  // aria-labelledby names the section after its heading, so a screen reader announces "Demo accounts".
  return (
    <section aria-labelledby="demo-accounts-heading" className="rounded-2xl border-2 border-dashed border-ink/40 bg-sand-100 p-4">
      {/* The heading with a small key icon. Its id matches aria-labelledby above. */}
      <h2 id="demo-accounts-heading" className="flex items-center gap-1.5 text-base font-semibold">
        {/* The icon is only decoration, so screen readers skip it. */}
        <KeyRound className="size-4 text-wood-700" aria-hidden="true" />
        Demo accounts
      </h2>
      {/* Show the shared password. Curly braces put a JavaScript value into the JSX. */}
      <p className="mt-1 text-xs text-slate-600">
        Password for all:{' '}
        <code className="rounded-md border border-ink/30 bg-paper px-1.5 py-0.5 font-semibold text-ink">{DEMO_PASSWORD}</code>
      </p>
      {/* A row of sticker buttons that wraps to the next line when there is no room. */}
      <div className="mt-4 flex flex-wrap gap-2.5">
        {/* One button per demo account. map() turns each account into a <Button>. */}
        {/* key: a unique id, so React can tell the items in a list apart. */}
        {/* onClick: an arrow function, so onSelect runs only on click, not during rendering. */}
        {/* aria-label: a longer name for screen readers that says what the click does. */}
        {/* leftIcon and className come from ROLE_STICKERS: the role icon, colour and tilt. */}
        {DEMO_ACCOUNTS.map((account) => (
          <Button
            key={account.id}
            size="sm"
            variant="outline"
            leftIcon={ROLE_STICKERS[account.role].icon}
            className={cn('rounded-full', ROLE_STICKERS[account.role].className)}
            onClick={() => onSelect({ email: account.email, password: DEMO_PASSWORD })}
            aria-label={`Fill the form with the ${ROLE_LABELS[account.role]} demo account, ${account.email}`}
          >
            {/* The button text on screen: the role name, like "Admin". */}
            {ROLE_LABELS[account.role]}
          </Button>
        ))}
      </div>
      {/* A note with a link to the demo invite page, under a dashed line. */}
      {/* {' '} adds a space that JSX would otherwise drop at the end of the line. */}
      <p className="mt-4 border-t-2 border-dashed border-ink/20 pt-3 text-xs text-slate-600">
        New employees get an invite by email.{' '}
        {/* "to" is the address of the invite page, built from the demo token. */}
        {/* Ink text with a thick wood underline; the underline turns ink on hover. */}
        <Link
          to={`/invite/${DEMO_INVITE_TOKEN}`}
          className="focus-ring inline-flex items-center gap-1 rounded font-display font-semibold text-ink underline decoration-wood-500 decoration-2 underline-offset-2 hover:decoration-ink"
        >
          {/* aria-hidden hides the icon from screen readers, because the text already says it all. */}
          <MailCheck className="size-3.5" aria-hidden="true" />
          Try a demo invite
        </Link>
      </p>
    </section>
  );
}
