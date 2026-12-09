// Icons from the lucide-react icon set.
import { AlertTriangle, Award, CheckCircle2, Clock, PlayCircle } from 'lucide-react';
// Shared UI building blocks: a message box and a progress bar.
import { Alert, ProgressBar } from '@/components/ui';
// One number with its label.
import StatTile from '@/components/profile/StatTile';

/** 330 -> "5 h 30 min", 45 -> "45 min" */
// A plain helper function (not a component) that turns minutes into readable text.
function formatMinutes(minutes) {
  // Whole hours. Math.floor rounds down.
  const hours = Math.floor(minutes / 60);
  // The minutes left over. "%" gives the remainder of the division.
  const rest = minutes % 60;
  // Less than one hour: only minutes.
  if (hours === 0) return `${rest} min`;
  // Full hours: only hours. Otherwise: hours and minutes.
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** The numbers at the top of a profile: overall, mandatory, overdue, certificates. */
// summary: the training numbers of the person. isOwnProfile: true when viewers look at their own profile.
export default function TrainingSummary({ summary, isOwnProfile }) {
  // Take the mandatory and certificate numbers out of the summary (destructuring).
  const { mandatory, certificates } = summary;
  // true when there are mandatory courses and all of them are done.
  const mandatoryDone = mandatory.total > 0 && mandatory.completed === mandatory.total;

  // A section named after its heading. It stacks its parts with space between them.
  return (
    <section aria-labelledby="summary-heading" className="grid grid-cols-1 gap-4">
      {/* A heading for screen readers only (sr-only). It gives the section a name. */}
      <h2 id="summary-heading" className="sr-only">
        Training summary
      </h2>

      {/* A warning when mandatory courses are overdue. */}
      {/* The title uses "course is" for 1, and "courses are" for more. */}
      {mandatory.overdue > 0 && (
        <Alert variant="warning" title={`${mandatory.overdue} mandatory ${mandatory.overdue === 1 ? 'course is' : 'courses are'} overdue`}>
          {/* A different message for your own profile and for someone else's. */}
          {isOwnProfile
            ? 'Finish overdue mandatory training first. Your manager and the admins see it in their reports.'
            : 'This shows in the compliance reports until the training is complete.'}
        </Alert>
      )}

      {/* Two columns on large screens: progress on the left, number tiles on the right. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* The progress board: a big paper panel of the world (toon-panel, index.css). */}
        {/* content-center centers the content vertically. */}
        <div className="toon-panel grid content-center gap-5 p-5 sm:p-6">
          {/* All training. value is a percent, so the default max of 100 fits. */}
          <ProgressBar
            label={`All training: ${summary.completed} of ${summary.total} courses complete`}
            value={summary.completionPercent}
            showValue
            size="lg"
          />
          {/* Mandatory training: completed out of total. Green when all are done. */}
          <ProgressBar
            label={`Mandatory training: ${mandatory.completed} of ${mandatory.total} complete`}
            value={mandatory.completed}
            max={mandatory.total}
            showValue
            variant={mandatoryDone ? 'success' : 'brand'}
          />
          {/* Total learning time, with a small clock icon in the line of text. */}
          {/* toon-tag draws it as a small sticker; w-fit keeps it as wide as its text. */}
          <p className="toon-tag w-fit bg-sand-100 text-sm font-medium">
            <Clock className="mr-1.5 inline size-4 align-[-3px] text-wood-700" aria-hidden="true" />
            {formatMinutes(summary.learningMinutes)} of learning so far
          </p>
        </div>

        {/* The number stickers in a 2 by 2 grid. A <dl>, because each StatTile has a dt and a dd. */}
        <dl className="grid grid-cols-2 gap-4">
          {/* Completed courses. */}
          <StatTile icon={CheckCircle2} tone="success" label="Completed" value={summary.completed} />
          {/* Courses in progress, with the number not started as a hint. */}
          <StatTile
            icon={PlayCircle}
            tone="brand"
            label="In progress"
            value={summary.inProgress}
            hint={`${summary.notStarted} not started`}
          />
          {/* Overdue courses. Red only when there is at least one. */}
          <StatTile
            icon={AlertTriangle}
            tone={summary.overdue > 0 ? 'danger' : 'neutral'}
            label="Overdue"
            value={summary.overdue}
          />
          {/* Valid certificates. The hint appears only when some are expiring or expired. */}
          {/* undefined means "no hint", so StatTile shows nothing there. */}
          <StatTile
            icon={Award}
            tone="award"
            label="Valid certificates"
            value={certificates.valid}
            hint={
              certificates.expiringSoon + certificates.expired > 0
                ? `${certificates.expiringSoon} expiring, ${certificates.expired} expired`
                : undefined
            }
          />
        </dl>
      </div>
    </section>
  );
}
