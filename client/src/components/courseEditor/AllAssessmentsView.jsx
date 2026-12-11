// The plain kit.
import { EmptyMessage, Panel, Tag, table } from '@/components/staff';
// The question and hand-in words.
import { QUESTION_KIND_LABELS, SUBMISSION_FORMAT_LABELS } from '@/constants/courses';
// The activity words and the assessment kinds.
import { ACTIVITY_TYPE_LABELS, ACTIVITY_TYPES, ASSESSMENT_TYPES } from '@/constants/learning';

/** A short summary of an assessment's setup, like "5 questions · pass 70%". */
function setupOf(activity) {
  if (activity.type === ACTIVITY_TYPES.QUIZ) {
    const kinds = [...new Set(activity.questions.map((question) => QUESTION_KIND_LABELS[question.kind]))].join(', ');
    return `${activity.questions.length} questions (${kinds}) · pass ${activity.passPercent}%`;
  }
  const deadline = activity.dueInDays ? ` · due ${activity.dueInDays} days after assigning` : '';
  return `${activity.marks} marks · pass ${activity.passPercent}% · ${(activity.formats ?? []).map((format) => SUBMISSION_FORMAT_LABELS[format]).join(', ')}${deadline}`;
}

/** Every assessment of the course in one table, with its setup and how many trainees used it. */
export default function AllAssessmentsView({ data, onSelect }) {
  const rows = data.modules.flatMap((module) => module.activities.filter((activity) => ASSESSMENT_TYPES.includes(activity.type)).map((activity) => ({ module, activity })));
  return (
    <Panel title={`All assessments (${rows.length})`} description="Quizzes, assignments and practical tasks. Open one to edit its questions, marks and deadline." padded={false}>
      {rows.length === 0 ? (
        <EmptyMessage title="No assessments yet.">Add a quiz, an assignment or a practical task to a module.</EmptyMessage>
      ) : (
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>Assessment</th>
                <th className={table.th}>Type</th>
                <th className={table.th}>Setup</th>
                <th className={table.th}>Completed</th>
                <th className={table.th}>Hand-ins</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ module, activity }) => (
                <tr key={activity.id} className={table.row}>
                  <td className={table.td}>
                    <button type="button" onClick={() => onSelect(`activity:${activity.id}`)} className="text-left font-medium text-emerald-800 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-emerald-700">
                      {activity.title}
                    </button>
                    <p className="text-xs text-zinc-500">{module.title}</p>
                  </td>
                  <td className={table.td}><Tag tone="blue">{ACTIVITY_TYPE_LABELS[activity.type]}</Tag></td>
                  <td className={`${table.td} text-xs text-zinc-600`}>{setupOf(activity)}</td>
                  <td className={`${table.td} tabular-nums`}>{activity.usage.completedCount}</td>
                  <td className={`${table.td} tabular-nums`}>{activity.usage.submissionCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
