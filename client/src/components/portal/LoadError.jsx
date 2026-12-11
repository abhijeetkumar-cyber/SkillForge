// Link goes to another page without a full reload.
import { Link } from 'react-router';
// UI kit parts.
import { Alert, Button, buttonClasses } from '@/components/ui';

/**
 * The error state of a portal list or panel: the service message and the way forward.
 *   401: the session ended, so a link to log in again.
 *   500 or a network error (no status): a "Try again" button that runs the query again.
 * error: the ApiError from TanStack Query. onRetry: the query's refetch(). title: the heading.
 */
export default function LoadError({ error, onRetry, title = 'This could not be loaded', className }) {
  return (
    <Alert variant="error" title={title} className={className}>
      {/* The message from the service, such as "Only an admin can invite people." */}
      <p>{error.message}</p>
      {error.status === 401 && (
        <Link to="/login" className={buttonClasses({ variant: 'outline', size: 'sm', className: 'mt-3' })}>
          Log in again
        </Link>
      )}
      {/* A 4xx answer will not change on a retry, so the button shows only for server or network errors. */}
      {(error.status >= 500 || !error.status) && onRetry && (
        <Button size="sm" variant="outline" className="mt-3" onClick={onRetry}>
          Try again
        </Button>
      )}
    </Alert>
  );
}
