// Navigate moves to another address; Outlet shows the child route; useParams reads the address ids.
import { Navigate, Outlet, useParams } from 'react-router';
// The role values.
import { ROLES } from '@/constants/roles';
// The logged-in user.
import { useAuth } from '@/hooks/useAuth';

/**
 * A route wrapper: trainees see the child page; staff (admin, manager, trainer) go to the same
 * thing in the management workspace. to(params) gives the workspace address.
 *   { element: <StaffRedirect to={(params) => wsPath.trainee(params.userId)} />, children: [...] }
 */
export default function StaffRedirect({ to }) {
  const { user } = useAuth();
  const params = useParams();
  // A trainee: show the page.
  if (!user || user.role === ROLES.EMPLOYEE) return <Outlet />;
  // Staff: replace the address, so Back does not return to the learner page.
  return <Navigate to={to(params)} replace />;
}
