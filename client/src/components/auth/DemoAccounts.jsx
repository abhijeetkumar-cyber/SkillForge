// Icons from the lucide-react icon set: one icon per role, and a key for the heading.
import { BriefcaseBusiness, GraduationCap, KeyRound, ShieldCheck, UserRound } from 'lucide-react';
// The shared button component of this project.
import { Button } from '@/components/ui';
// ROLES: the list of user roles. ROLE_LABELS: the readable name of each role.
import { ROLES, ROLE_LABELS } from '@/constants/roles';
// The password of every demo user that `npm run seed` (backend/scripts/seed-dev.js) makes in a development database.
// It never exists in production: the seed refuses to run there, and this file is not in a production build.
const DEMO_PASSWORD = 'Password123';

// One seeded account for each role (the same emails as backend/scripts/seed-dev.js).
const DEMO_ACCOUNTS = [
  { role: ROLES.EMPLOYEE, email: 'employee@skillforge.dev' },
  { role: ROLES.MANAGER, email: 'manager@skillforge.dev' },
  { role: ROLES.TRAINER, email: 'trainer@skillforge.dev' },
  { role: ROLES.ADMIN, email: 'admin@skillforge.dev' },
];

// The icon of each role button (the buttons are white pills with a hairline, the outline button).
const ROLE_ICONS = {
  [ROLES.EMPLOYEE]: { icon: UserRound },
  [ROLES.MANAGER]: { icon: BriefcaseBusiness },
  [ROLES.TRAINER]: { icon: GraduationCap },
  [ROLES.ADMIN]: { icon: ShieldCheck },
};

/**
 * Development helper under the login form: one button per seeded demo account.
 * A button fills the form; it does not log in by itself.
 * LoginForm loads it only when import.meta.env.DEV is true (npm run dev), so it is not in a production build.
 * The accounts exist only after `npm run seed` in backend/ against a development database.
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
            key={account.email}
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
      {/* A note about invites: in development the invite email is printed in the API log (EMAIL_PROVIDER=log). */}
      <p className="mt-4 border-t border-line pt-3 text-xs text-slate-600">
        New employees get an invite by email. In development, the invite link shows in the API log.
      </p>
    </section>
  );
}
