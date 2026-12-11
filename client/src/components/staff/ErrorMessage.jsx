// The retry icon and the warning icon.
import { CircleAlert, RotateCcw } from 'lucide-react';
// The plain button.
import StaffButton from '@/components/staff/StaffButton';

/** A failed request: the message from the service and a "Try again" button. */
export default function ErrorMessage({ error, onRetry, title = 'This could not be loaded.' }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2">
        <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          <span className="font-medium">{title}</span> {error?.message}
        </span>
      </p>
      {onRetry && (
        <StaffButton variant="secondary" size="sm" leftIcon={RotateCcw} onClick={onRetry}>
          Try again
        </StaffButton>
      )}
    </div>
  );
}
