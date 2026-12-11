// Link opens the next lesson or the course page.
import { Link } from 'react-router';
// Icons.
import { ArrowLeft, ArrowRight, CircleCheck, Circle } from 'lucide-react';
// UI kit parts.
import { Button, buttonClasses } from '@/components/ui';
// cn joins class names.
import { cn } from '@/lib/cn';

/**
 * The action bar at the bottom of every lesson, quiz and assignment: always in the same place.
 * It sticks to the bottom of the screen while the page scrolls.
 *   Left:  the checks still to do (reading time, read to the end, video started), or the status.
 *   Right: the main action (Mark complete, Submit answers, Hand in work) and "Next lesson".
 * primary: { label, onClick?, form?, disabled, loading } (form: the id of a form the button sends).
 * next: { to, label } or null (no next item yet: the button stays, disabled, so nothing moves).
 */
export default function LessonActionBar({ courseId, checks = [], status, primary, next, nextEnabled }) {
  return (
    <div className="sticky bottom-3 z-20 mt-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-gold-500/25 bg-forest-900 p-3 pl-4 text-ivory-50 shadow-[0_24px_50px_-24px_rgb(0_0_0/0.8)] sm:flex-row sm:items-center">
        {/* The checks and the status, read out when they change. */}
        <div className="min-w-0 flex-1" aria-live="polite">
          {status && <p className="text-sm font-medium text-ivory-50">{status}</p>}
          {checks.length > 0 && (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium">
              {checks.map((check) => (
                <li key={check.label} className={cn('flex items-center gap-1.5', check.done ? 'text-gold-200' : 'text-ivory-50/65')}>
                  {check.done ? <CircleCheck className="size-3.5" aria-hidden="true" /> : <Circle className="size-3.5" aria-hidden="true" />}
                  {check.label}
                  <span className="sr-only">{check.done ? ' (done)' : ' (to do)'}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {/* The buttons, always in this order. */}
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/courses/${courseId}`} className={buttonClasses({ variant: 'ghost', size: 'sm', className: 'text-ivory-50/80 hover:bg-white/[0.08] hover:text-ivory-50' })}>
            <ArrowLeft className="size-4" aria-hidden="true" /> Course
          </Link>
          {primary && (
            <Button
              type={primary.form ? 'submit' : 'button'}
              form={primary.form}
              variant="game"
              size="sm"
              onClick={primary.onClick}
              disabled={primary.disabled}
              isLoading={primary.loading}
              loadingText="Checking..."
            >
              {primary.label}
            </Button>
          )}
          {nextEnabled && next ? (
            <Link to={next.to} className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
              {next.label} <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          ) : (
            <Button variant="secondary" size="sm" disabled rightIcon={ArrowRight}>{next?.label ?? 'Next lesson'}</Button>
          )}
        </div>
      </div>
    </div>
  );
}
