// Icons.
import { CalendarClock, ClipboardList, Hash, Medal, Repeat, Target } from 'lucide-react';
// The hand-in formats and their words.
import { SUBMISSION_FORMAT_LABELS } from '@/constants/courses';
// The date text.
import { formatDate } from '@/lib/dates';

/** One fact: an icon, a label and a value. */
function Fact({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-gold-700" aria-hidden="true" />
      <div>
        <dt className="text-[0.6875rem] font-semibold tracking-[0.14em] text-slate-600 uppercase">{label}</dt>
        <dd className="text-sm font-medium text-slate-900">{value}</dd>
      </div>
    </div>
  );
}

/**
 * The facts of a quiz or an assignment before the trainee starts: questions or task, total marks,
 * what passes, the attempts, the deadline and (assignments) what to hand in.
 * activity: openActivity().activity. attempts: openActivity().attempts.
 */
export default function AssessmentFacts({ activity, attempts }) {
  const isQuiz = activity.type === 'quiz';
  // The attempts in words: "1 of 3 used", "No limit (2 used)" or "One attempt only".
  let attemptsText = 'No limit';
  if (attempts) {
    if (!attempts.retakeAllowed) attemptsText = attempts.used > 0 ? 'One attempt only (used)' : 'One attempt only';
    else if (attempts.max) attemptsText = `${attempts.used} of ${attempts.max} used`;
    else if (attempts.used > 0) attemptsText = `No limit (${attempts.used} used)`;
  }
  return (
    <dl className="grid grid-cols-1 gap-4 rounded-2xl border border-line bg-white p-5 sm:grid-cols-2 lg:grid-cols-3">
      {isQuiz && <Fact icon={Hash} label="Questions" value={activity.questionCount} />}
      <Fact icon={Medal} label="Total marks" value={activity.totalMarks ?? '—'} />
      <Fact icon={Target} label="To pass" value={isQuiz ? `${activity.passPercent}% or more` : `${activity.passPercent ?? 60}% of the marks, checked by your trainer`} />
      <Fact icon={Repeat} label={isQuiz ? 'Attempts' : 'Hand-ins'} value={attemptsText} />
      <Fact icon={CalendarClock} label="Deadline" value={activity.dueAt ? formatDate(activity.dueAt) : 'No deadline'} />
      {!isQuiz && activity.formats && <Fact icon={ClipboardList} label="Hand in" value={activity.formats.map((format) => SUBMISSION_FORMAT_LABELS[format]).join(', ')} />}
    </dl>
  );
}
