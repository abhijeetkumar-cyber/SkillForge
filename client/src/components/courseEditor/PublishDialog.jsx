// The icons.
import { CircleAlert, CircleCheck } from 'lucide-react';
// The plain kit.
import { StaffButton, StaffDialog } from '@/components/staff';
// The course statuses.
import { COURSE_STATUS } from '@/constants/courses';

/**
 * Check and confirm "Publish updates" (or "Publish course" for a course that was never published).
 * It lists the changes, what still stops publishing, and what the trainees will see.
 */
export default function PublishDialog({ open, data, busy, error, onPublish, onClose }) {
  const isFirst = data.course.status === COURSE_STATUS.DRAFT;
  const problems = data.publishProblems;
  const assigned = data.assignments.total;
  return (
    <StaffDialog
      open={open}
      onClose={onClose}
      size="md"
      title={isFirst ? 'Publish course' : 'Publish updates'}
      description={isFirst ? 'The course can then be assigned to trainees.' : 'Trainees see the new version at once.'}
      footer={
        <>
          <StaffButton variant="secondary" onClick={onClose} disabled={busy}>Cancel</StaffButton>
          <StaffButton onClick={onPublish} loading={busy} disabled={problems.length > 0}>{isFirst ? 'Publish course' : 'Publish updates'}</StaffButton>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        {problems.length > 0 ? (
          <section aria-labelledby="publish-problems" className="rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
            <h3 id="publish-problems" className="flex items-center gap-2 font-medium">
              <CircleAlert className="size-4" aria-hidden="true" /> Fix these first
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {problems.map((problem) => <li key={problem}>{problem}</li>)}
            </ul>
          </section>
        ) : (
          <p className="flex items-center gap-2 text-emerald-800">
            <CircleCheck className="size-4" aria-hidden="true" /> The course is ready to publish.
          </p>
        )}
        {!isFirst && (
          <section aria-labelledby="publish-changes">
            <h3 id="publish-changes" className="font-medium text-zinc-900">Changes ({data.draft.changes.length})</h3>
            <ul className="mt-2 max-h-60 list-disc space-y-1 overflow-y-auto pl-5 text-zinc-700">
              {data.draft.changes.map((change, index) => <li key={`${index}-${change}`}>{change}</li>)}
            </ul>
          </section>
        )}
        {!isFirst && (
          <p className="rounded-md border border-zinc-200 bg-zinc-50 p-3 text-zinc-700">
            {assigned} {assigned === 1 ? 'trainee has' : 'trainees have'} this course. Their completed work, scores and hand-ins stay.
            New lessons appear in their course; replaced files open the new version.
          </p>
        )}
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-800">{error}</p>}
      </div>
    </StaffDialog>
  );
}
