// useState keeps the open file dialog.
import { useState } from 'react';
// Link goes back; useParams reads the submission id; useLocation reads the page to go back to.
import { Link, useParams, useLocation } from 'react-router';
// useQuery loads the work; useMutation saves the review.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// react-hook-form keeps the form; zodResolver checks it with the schema.
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The icons.
import { ExternalLink, Eye } from 'lucide-react';
// The plain kit.
import { ErrorMessage, FormError, LoadingState, PageHeader, Panel, StaffButton, Tag, TextAreaField, TextField, staffToast } from '@/components/staff';
// The file viewer.
import FilePreviewDialog from '@/components/trainer/FilePreviewDialog';
// The review statuses and their words.
import { REVIEW_STATUS, REVIEW_STATUS_LABELS } from '@/constants/courses';
import { ACTIVITY_TYPE_LABELS } from '@/constants/learning';
// The workspace addresses.
import { wsPath } from '@/constants/workspace';
// Dates in words.
import { formatDate } from '@/lib/dates';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The review schema.
import { reviewSchema } from '@/schemas/submissionSchemas';
// The submissions service.
import { getSubmission, reviewSubmission } from '@/services/submissionService';

const REVIEW_TONES = { [REVIEW_STATUS.PENDING]: 'amber', [REVIEW_STATUS.PASSED]: 'green', [REVIEW_STATUS.RETURNED]: 'red' };

/**
 * One piece of handed-in work (/workspace/reviews/:submissionId): the task as the trainee saw it,
 * the answer (text, link, file, short answers), earlier attempts, and the review form (the trainer of
 * the course, the trainee's trainer or manager, or an admin, while the work waits). Others see it read-only.
 */
export default function ReviewPage() {
  const { submissionId } = useParams();
  // A trainee profile that opened this page sends where to go back (state.backTo, state.backLabel).
  const location = useLocation();
  const back = location.state?.backTo ? { to: location.state.backTo, label: location.state.backLabel ?? 'Back' } : { to: wsPath.reviews, label: 'Back to the reviews' };
  const query = useQuery({ queryKey: wsKeys.submission(submissionId), queryFn: () => getSubmission(submissionId) });
  // The file dialog is open.
  const [viewFile, setViewFile] = useState(false);

  if (query.isPending) return <LoadingState label="Loading the work…" />;
  if (query.isError) {
    return (
      <div className="space-y-4">
        <title>Review | SkillForge</title>
        <ErrorMessage error={query.error} onRetry={() => query.refetch()} title="This work could not be loaded." />
        <Link to={back.to} className="text-sm font-medium text-emerald-800 hover:underline">{back.label}</Link>
      </div>
    );
  }
  const { submission, trainee, activity, earlierAttempts, permissions } = query.data;

  return (
    <div className="space-y-6">
      <title>{`Review: ${activity?.title ?? 'Work'} | SkillForge`}</title>
      {/* back: the page that opened this one (a trainee profile or the review list). */}
      <PageHeader
        back={back}
        title={activity?.title ?? 'Deleted task'}
        description={[ACTIVITY_TYPE_LABELS[activity?.type], submission.course?.title, trainee?.name, `Attempt ${submission.attempt}`].filter(Boolean).join(' · ')}
        meta={<Tag tone={REVIEW_TONES[submission.status] ?? 'neutral'}>{REVIEW_STATUS_LABELS[submission.status] ?? submission.status}</Tag>}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-6">
          {activity && (
            <Panel title="The task">
              {activity.changedSinceSubmission && <p className="mb-3 rounded-md border border-amber-200 bg-amber-50 p-2 text-sm text-amber-900">The task changed after this was handed in. This is the version the trainee saw.</p>}
              {activity.prompt && <p className="text-sm whitespace-pre-line text-zinc-800">{activity.prompt}</p>}
              {activity.checklist.length > 0 && (
                <ul className="mt-3 list-disc pl-5 text-sm text-zinc-700">
                  {activity.checklist.map((item) => <li key={item}>{item}</li>)}
                </ul>
              )}
              <p className="mt-3 text-sm text-zinc-600">Pass mark: {activity.passMarks} of {submission.maxMarks} marks ({activity.passPercent}%).</p>
            </Panel>
          )}
          <Panel title="The answer" description={`Handed in ${formatDate(submission.submittedAt)}${submission.isLate ? ' (after the deadline)' : ''}`}>
            <div className="space-y-4 text-sm">
              {submission.text && <p className="whitespace-pre-line text-zinc-800">{submission.text}</p>}
              {submission.link && (
                <a href={submission.link} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 font-medium text-emerald-800 hover:underline">
                  <ExternalLink className="size-4" aria-hidden="true" />
                  {submission.link}
                </a>
              )}
              {submission.file && <StaffButton variant="secondary" size="sm" leftIcon={Eye} onClick={() => setViewFile(true)}>Open {submission.file.name}</StaffButton>}
              {submission.answers && (
                <ol className="space-y-3">
                  {submission.answers.map((answer, index) => (
                    <li key={answer.questionId} className="rounded-md border border-zinc-200 p-3">
                      <p className="font-medium text-zinc-900">{index + 1}. {answer.question}</p>
                      <p className="mt-1 whitespace-pre-line text-zinc-800">{answer.answer || 'No answer.'}</p>
                      {answer.guidance && <p className="mt-2 text-xs text-zinc-500">Guidance: {answer.guidance}</p>}
                    </li>
                  ))}
                </ol>
              )}
              {submission.autoScore !== null && submission.autoScore !== undefined && <p className="text-zinc-600">Automatic score of the other questions: {submission.autoScore}%.</p>}
              {!submission.text && !submission.link && !submission.file && !submission.answers && <p className="text-zinc-500">No answer content.</p>}
            </div>
          </Panel>
          {earlierAttempts.length > 0 && (
            <Panel title="Earlier attempts" padded={false}>
              <ul className="divide-y divide-zinc-100">
                {earlierAttempts.map((attempt) => (
                  <li key={attempt.id} className="px-4 py-3 text-sm">
                    <p className="font-medium text-zinc-900">
                      Attempt {attempt.attempt} · {REVIEW_STATUS_LABELS[attempt.status]} {attempt.marks !== null && attempt.marks !== undefined ? `· ${attempt.marks}/${attempt.maxMarks}` : ''}
                    </p>
                    {attempt.feedback && <p className="mt-1 text-zinc-600">{attempt.feedback}</p>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
        <div>
          {permissions.canReview ? (
            <ReviewForm submission={submission} />
          ) : (
            <Panel title="Review">
              {submission.status === REVIEW_STATUS.PENDING ? (
                <p className="text-sm text-zinc-600">This work waits for the trainer of the course, the trainee’s trainer or manager, or an admin.</p>
              ) : (
                <div className="space-y-2 text-sm">
                  <p><span className="text-zinc-500">Marks: </span>{submission.marks}/{submission.maxMarks}</p>
                  <p><span className="text-zinc-500">By: </span>{submission.reviewedBy?.name ?? '—'}{submission.reviewedAt ? ` · ${formatDate(submission.reviewedAt)}` : ''}</p>
                  {submission.feedback && <p className="whitespace-pre-line text-zinc-800">{submission.feedback}</p>}
                </div>
              )}
            </Panel>
          )}
        </div>
      </div>
      {submission.file && <FilePreviewDialog open={viewFile} file={submission.file} onClose={() => setViewFile(false)} />}
    </div>
  );
}

/** The review form: marks, feedback, then Pass or Return for changes. */
function ReviewForm({ submission }) {
  const queryClient = useQueryClient();
  const { register, handleSubmit, setValue, setError, formState } = useForm({
    resolver: zodResolver(reviewSchema),
    mode: 'onTouched',
    defaultValues: { decision: REVIEW_STATUS.PASSED, marks: '', feedback: '' },
  });
  const { errors } = formState;
  const save = useMutation({
    mutationFn: (values) => reviewSubmission(submission.id, values),
    onSuccess: (answer) => {
      // The review list, the overview, the profile and the trainee's progress change.
      queryClient.invalidateQueries();
      staffToast.success(answer.submission.status === REVIEW_STATUS.PASSED ? 'The work is passed.' : 'The work is returned with your feedback.');
    },
    onError: (error) => setError(error.field ?? 'root.server', { type: 'server', message: error.message }),
  });

  /** Set the decision of the clicked button, then send the form. */
  function submitWith(decision) {
    setValue('decision', decision);
    handleSubmit((values) => save.mutate(values))();
  }

  return (
    <Panel title="Your review">
      <form noValidate onSubmit={(event) => event.preventDefault()} className="space-y-4">
        <TextField label={`Marks (0 to ${submission.maxMarks})`} type="number" inputMode="numeric" min={0} max={submission.maxMarks} required error={errors.marks?.message} {...register('marks')} />
        <TextAreaField label="Feedback" rows={5} hint="Required when you return the work: say what to change." error={errors.feedback?.message} {...register('feedback')} />
        <FormError message={errors.root?.server?.message ?? errors.decision?.message} />
        <div className="flex flex-wrap gap-2">
          <StaffButton loading={save.isPending && save.variables?.decision === REVIEW_STATUS.PASSED} disabled={save.isPending} onClick={() => submitWith(REVIEW_STATUS.PASSED)}>Pass</StaffButton>
          <StaffButton variant="danger" loading={save.isPending && save.variables?.decision === REVIEW_STATUS.RETURNED} disabled={save.isPending} onClick={() => submitWith(REVIEW_STATUS.RETURNED)}>Return for changes</StaffButton>
        </div>
      </form>
    </Panel>
  );
}
