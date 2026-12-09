// useState holds the passed result.
import { useState } from 'react';
// useQuery opens the activity (the service saves the start time and sends the content).
import { useQuery } from '@tanstack/react-query';
// UI kit parts.
import { Alert, Button, Modal, Spinner } from '@/components/ui';
// The activity kinds and names.
import { ACTIVITY_STATUS, ACTIVITY_TYPES, ACTIVITY_TYPE_LABELS } from '@/constants/learning';
// The four activity screens and the result view.
import ActivityResult from '@/components/learning/ActivityResult';
import AssignmentActivity from '@/components/learning/AssignmentActivity';
import LessonActivity from '@/components/learning/LessonActivity';
import QuizActivity from '@/components/learning/QuizActivity';
import VideoActivity from '@/components/learning/VideoActivity';
// The cache keys.
import { queryKeys } from '@/lib/queryClient';
// The service functions.
import { completeActivity, openActivity } from '@/services/courseLearningService';

// The screen of each activity kind.
const SCREENS = {
  [ACTIVITY_TYPES.LESSON]: LessonActivity,
  [ACTIVITY_TYPES.VIDEO]: VideoActivity,
  [ACTIVITY_TYPES.QUIZ]: QuizActivity,
  [ACTIVITY_TYPES.ASSIGNMENT]: AssignmentActivity,
};

/**
 * The dialog of one activity. Clicking a checkpoint only opens this dialog;
 * credit comes only when the service accepts the evidence.
 *
 * activityId: the activity to show, or null (closed).
 * onCompleted(result): called once when the service accepts the work.
 * onClose: closes the dialog.
 */
export default function ActivityModal({ activityId, onCompleted, onClose }) {
  // The accepted result, to show the "complete" view.
  const [result, setResult] = useState(null);
  // Open the activity. gcTime 0: forget it when closed, so the next open asks the service again.
  const query = useQuery({
    queryKey: queryKeys.courseActivity(activityId),
    queryFn: () => openActivity(activityId),
    enabled: Boolean(activityId),
    staleTime: Infinity,
    gcTime: 0,
  });

  // Send the evidence. A pass is reported to the page and shown here.
  async function submit(evidence) {
    const answer = await completeActivity(activityId, evidence);
    if (answer.passed) {
      setResult(answer);
      onCompleted(answer);
    }
    return answer;
  }

  // Close and forget the result, so the next activity starts clean.
  function close() {
    setResult(null);
    onClose();
  }

  const data = query.data;
  const Screen = data ? SCREENS[data.activity.type] : null;
  // The title and the line under it.
  const title = data?.activity.title ?? 'Loading activity';
  const description = data
    ? `${ACTIVITY_TYPE_LABELS[data.activity.type]} · about ${data.activity.minutes} min · +${data.activity.xp} XP`
    : undefined;

  return (
    // closeOnBackdrop off: a stray click must not throw away a half-written answer.
    <Modal open={Boolean(activityId)} onClose={close} title={title} description={description} size="lg" closeOnBackdrop={false}>
      {/* Loading. */}
      {query.isPending && (
        <div className="grid place-items-center py-10">
          <Spinner label="Opening the activity" />
        </div>
      )}
      {/* An error, like a locked activity. */}
      {query.isError && (
        <div className="flex flex-col gap-3">
          <Alert variant="error" title="This activity could not open">
            {query.error.message}
          </Alert>
          <Button variant="outline" onClick={() => query.refetch()}>
            Try again
          </Button>
        </div>
      )}
      {/* Passed: the result view. */}
      {result && <ActivityResult result={result} onContinue={close} />}
      {/* Already done (opened again for review). */}
      {!result && data?.status === ACTIVITY_STATUS.COMPLETED && <Alert variant="success">You already completed this activity.</Alert>}
      {/* The activity itself. key: a new activity gets a fresh screen. */}
      {!result && data?.status === ACTIVITY_STATUS.CURRENT && Screen && (
        <Screen key={data.activity.id} activity={data.activity} startedAt={data.startedAt} rules={data.rules} onSubmit={submit} />
      )}
    </Modal>
  );
}
