// Icons for the small pictures.
import { Check, CheckCircle2, FileText, Link2, Lock, Mail, RotateCcw } from 'lucide-react';
// cn joins class names.
import { cn } from '@/lib/cn';

/**
 * Small, quiet pictures of the real SkillForge screens, one per capability place. They are
 * decoration (aria-hidden): the panel text already says everything. They show sample names to
 * explain the screen; the real pages show the company's own data.
 */

// The shared look of one row in a picture: a hairline under it.
const ROW = 'flex items-center gap-2.5 border-b border-ivory/[0.07] py-2 last:border-b-0';

/** A thin progress line. value: 0 to 100. */
function Meter({ value }) {
  return (
    <span className="block h-px w-full bg-ivory/15">
      <span className="block h-px bg-champagne" style={{ width: `${value}%` }} />
    </span>
  );
}

/** The course builder: the outline of a course, with its final section. */
function BuilderPreview() {
  return (
    <div>
      {['Module 1 · Policies', 'Module 2 · Practice', 'Final assessment'].map((name, index) => (
        <p key={name} className={ROW}>
          <span className="font-serif text-champagne tabular-nums">{String(index + 1).padStart(2, '0')}</span>
          <span className="min-w-0 flex-1 truncate">{name}</span>
          <span className="text-[0.625rem] tracking-[0.16em] text-sage uppercase">{index === 2 ? 'Required' : 'Draft'}</span>
        </p>
      ))}
    </div>
  );
}

/** Trainer management: hand-ins waiting for review, and one more attempt for a trainee. */
function TrainerPreview() {
  return (
    <div>
      {[
        [FileText, 'Asha · Final assignment', 'Review'],
        [RotateCcw, 'Ravi · Quiz, no tries left', 'One more'],
        [Link2, 'Meera · Personal link added', 'Opened'],
      ].map(([Icon, name, action]) => (
        <p key={name} className={ROW}>
          <Icon className="size-3.5 shrink-0 text-champagne" />
          <span className="min-w-0 flex-1 truncate">{name}</span>
          <span className="text-[0.625rem] tracking-[0.16em] text-sage uppercase">{action}</span>
        </p>
      ))}
    </div>
  );
}

/** The learning path: done, current, locked. */
function PathsPreview() {
  return (
    <div>
      {[
        ['Information security', 'Done', 100],
        ['Data protection', 'In progress', 45],
        ['Leading a team', 'Locked', 0],
      ].map(([name, status, value]) => (
        <div key={name} className={cn(ROW, 'flex-col items-stretch gap-1.5')}>
          <p className="flex items-center gap-2.5">
            {status === 'Locked' ? <Lock className="size-3.5 shrink-0 text-sage" /> : <CheckCircle2 className={cn('size-3.5 shrink-0', value === 100 ? 'text-champagne' : 'text-ivory/40')} />}
            <span className="min-w-0 flex-1 truncate">{name}</span>
            <span className="text-[0.625rem] tracking-[0.16em] text-sage uppercase">{status}</span>
          </p>
          <Meter value={value} />
        </div>
      ))}
    </div>
  );
}

/** Checked learning: the checks of a lesson, and the final quiz. */
function AssessmentsPreview() {
  return (
    <div>
      {['Read to the end', 'Watched the video'].map((name) => (
        <p key={name} className={ROW}>
          <Check className="size-3.5 shrink-0 text-champagne" />
          <span className="min-w-0 flex-1 truncate">{name}</span>
        </p>
      ))}
      <p className={ROW}>
        <CheckCircle2 className="size-3.5 shrink-0 text-sage" />
        <span className="min-w-0 flex-1 truncate">Final quiz · 2 of 3 attempts left</span>
      </p>
    </div>
  );
}

/** Progress tracking: three trainees with their status. */
function ProgressPreview() {
  return (
    <div>
      {[
        ['Asha', 'On track', 72],
        ['Ravi', 'Falling behind', 18],
        ['Meera', 'Completed', 100],
      ].map(([name, status, value]) => (
        <p key={name} className={ROW}>
          <span className="grid size-6 shrink-0 place-items-center rounded-full border border-ivory/15 font-serif text-[0.7rem]">{name[0]}</span>
          <span className="w-14 shrink-0 truncate">{name}</span>
          <span className="min-w-0 flex-1">
            <Meter value={value} />
          </span>
          <span className={cn('shrink-0 text-right text-[0.625rem] tracking-[0.12em] whitespace-nowrap uppercase', status === 'Falling behind' ? 'text-champagne' : 'text-sage')}>{status}</span>
        </p>
      ))}
    </div>
  );
}

/** Administration: invitations and their state. */
function AdminPreview() {
  return (
    <div>
      {[
        ['new.trainee@company.com', 'Sent'],
        ['team.lead@company.com', 'Accepted'],
      ].map(([email, status]) => (
        <p key={email} className={ROW}>
          <Mail className="size-3.5 shrink-0 text-champagne" />
          <span className="min-w-0 flex-1 truncate">{email}</span>
          <span className="text-[0.625rem] tracking-[0.16em] text-sage uppercase">{status}</span>
        </p>
      ))}
    </div>
  );
}

// The picture of each place (by place id in forestStory.js).
const PREVIEWS = {
  paths: PathsPreview,
  assessments: AssessmentsPreview,
  builder: BuilderPreview,
  trainer: TrainerPreview,
  progress: ProgressPreview,
  admin: AdminPreview,
};

/** The picture of one place. id: the place id. Nothing shows for an unknown id. */
export default function FeaturePreview({ id, className }) {
  const Preview = PREVIEWS[id];
  if (!Preview) return null;
  return (
    <div aria-hidden="true" className={cn('rounded-xl border border-ivory/[0.08] bg-pine-900/60 px-4 py-2 text-[0.8125rem] text-ivory/85', className)}>
      <Preview />
    </div>
  );
}
