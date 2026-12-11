// Link goes to another page. Outlet shows the matching child route.
import { Link, Outlet } from 'react-router';
// The lock icon of the "not for you" panel.
import { ShieldAlert } from 'lucide-react';
// UI kit parts.
import { Alert, buttonClasses } from '@/components/ui';
// The home page of each role.
import { homePathOf } from '@/constants/portal';
// The login session.
import { useAuth } from '@/hooks/useAuth';
// The far end of the forest path while the panel shows (learner pages; the workspace keeps its plain page).
import useWorldStation from '@/hooks/useWorldStation';

/** The "403" panel, in its own component so the world station hook runs only when it shows. */
function Forbidden({ user }) {
  // The far end of the path: this page is not for this role.
  useWorldStation('lost');
  return (
    <div className="world-page container-page pt-8">
      {/* The browser tab text. */}
      <title>Not allowed | SkillForge</title>
      {/* An ivory panel, easy to read both over the forest and on the plain workspace page. */}
      <section className="toon-panel max-w-xl p-6 sm:p-8" aria-labelledby="forbidden-title">
        <p className="grove-eyebrow flex items-center gap-2"><ShieldAlert className="size-4" aria-hidden="true" /> 403</p>
        <h1 id="forbidden-title" className="mt-2 text-3xl">You cannot see this page</h1>
        <p className="mt-2 text-slate-600">This page belongs to another role.</p>
        {/* The same message the API sends with 403 FORBIDDEN, and the way back home. */}
        <Alert variant="warning" title="Not allowed for your role" className="mt-5">
          <p>Your account does not have access to this page.</p>
          <Link to={homePathOf(user)} className={buttonClasses({ variant: 'outline', size: 'sm', className: 'mt-3' })}>
            Go to my home page
          </Link>
        </Alert>
      </section>
    </div>
  );
}

/**
 * A layout route for pages of some roles only. Put it inside RequireAuth:
 *   { element: <RequireRole roles={[ROLES.ADMIN]} />, children: [...] }
 * Other roles see a "403" panel. Like RequireAuth, this only decides what the browser shows:
 * every service checks the role again and answers 403 FORBIDDEN.
 */
export default function RequireRole({ roles }) {
  // RequireAuth runs first, so the user is known here.
  const { user } = useAuth();
  // The role is allowed: render the child page.
  if (user && roles.includes(user.role)) return <Outlet />;
  // Any other role: the panel.
  return <Forbidden user={user} />;
}
