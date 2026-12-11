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

// One account for each role: the first user of that role in the mock data.
// Object.values(ROLES) gives an array of role values. map() turns each role into a user.
// This runs once, when the file loads, not on every render.
const DEMO_ACCOUNTS = Object.values(ROLES).map((role) => users.find((user) => user.role === role));

// The icon of each role button (the buttons are white pills with a hairline, the outline button).
const ROLE_ICONS = {
  [ROLES.EMPLOYEE]: { icon: UserRound },
  [ROLES.MANAGER]: { icon: BriefcaseBusiness },
  [ROLES.TRAINER]: { icon: GraduationCap },
  [ROLES.ADMIN]: { icon: ShieldCheck },
};

/**
 * Phase 1 helper under the login form: one button per demo account, and a
 * link to a demo invite. A button fills the form; it does not log in by itself.
 * It reads the mock data directly because it exists only while there is no
 * real backend. Real pages get data through src/services/.
 */
// onSelect: a function from the parent (LoginForm) that fills the form fields.
export default function DemoAccounts({ onSelect }) {
  // A white box with a dashed warm border.
  // aria-labelledby names the section after its heading, so a screen reader announces "Demo accounts".
  return (
    <section aria-labelledby="demo-accounts-heading" className="rounded-2xl border border-dashed border-slate-300 bg-white p-4">
      {/* The heading with a small key icon. Its id matches aria-labelledby above. */}
      <h2 id="demo-accounts-heading" className="flex items-center gap-1.5 text-base font-semibold">
        {/* The icon is only decoration, so screen readers skip it. */}
        <KeyRound className="size-4 text-gold-700" aria-hidden="true" />
        Demo accounts
      </h2>
      {/* Show the shared password. Curly braces put a JavaScript value into the JSX. */}
      <p className="mt-1 text-xs text-slate-600">
        Password for all:{' '}
        <code className="rounded-md border border-line bg-ivory-50 px-1.5 py-0.5 font-semibold text-forest-900">{DEMO_PASSWORD}</code>
      </p>
      {/* A row of buttons that wraps to the next line when there is no room. */}
      <div className="mt-4 flex flex-wrap gap-2.5">
        {/* One button per demo account. map() turns each account into a <Button>. */}
        {/* key: a unique id, so React can tell the items in a list apart. */}
        {/* onClick: an arrow function, so onSelect runs only on click, not during rendering. */}
        {/* aria-label: a longer name for screen readers that says what the click does. */}
        {/* leftIcon comes from ROLE_ICONS: the role icon. */}
        {DEMO_ACCOUNTS.map((account) => (
          <Button
            key={account.id}
            size="sm"
            variant="outline"
            leftIcon={ROLE_ICONS[account.role].icon}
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
      <p className="mt-4 border-t border-line pt-3 text-xs text-slate-600">
        New employees get an invite by email.{' '}
        {/* "to" is the address of the invite page, built from the demo token. */}
        {/* Ink text with a thick wood underline; the underline turns ink on hover. */}
        <Link
          to={`/invite/${DEMO_INVITE_TOKEN}`}
          className="focus-ring inline-flex items-center gap-1 rounded font-medium text-forest-700 underline decoration-gold-500 decoration-1 underline-offset-4 hover:text-forest-900"
        >
          {/* aria-hidden hides the icon from screen readers, because the text already says it all. */}
          <MailCheck className="size-3.5" aria-hidden="true" />
          Try a demo invite
        </Link>
      </p>
    </section>
  );
}
