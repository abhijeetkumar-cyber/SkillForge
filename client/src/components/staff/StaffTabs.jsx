// useId links each tab to its panel.
import { useId, useRef } from 'react';
// cn joins class names.
import { cn } from '@/lib/cn';

/**
 * Plain tabs (the WAI-ARIA tabs pattern): Left and Right arrows move between tabs, Home and End
 * jump to the ends. The open tab lives in the page (often in the address: ?tab=), so a refresh keeps it.
 *   <StaffTabs label="Trainee profile" tabs={[{ id: 'overview', label: 'Overview' }]} value={tab} onChange={setTab}>
 *     {content of the open tab}
 *   </StaffTabs>
 * No animation: the content changes at once.
 */
export default function StaffTabs({ label, tabs, value, onChange, children }) {
  const baseId = useId();
  // The tab buttons, to move focus with the arrow keys.
  const refs = useRef([]);

  /** Arrow keys, Home and End move to another tab and open it. */
  function handleKeyDown(event, index) {
    const last = tabs.length - 1;
    const next = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    refs.current[next]?.focus();
    onChange(tabs[next].id);
  }

  return (
    <div>
      {/* overflow-x-auto: on a phone the tab row scrolls sideways instead of making the page wider. */}
      <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto border-b border-zinc-200">
        {tabs.map((tab, index) => {
          const selected = tab.id === value;
          return (
            <button
              key={tab.id}
              ref={(element) => {
                refs.current[index] = element;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel`}
              // Only the open tab is in the Tab order; the arrows reach the others.
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cn(
                '-mb-px min-h-10 border-b-2 px-3 text-sm font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-emerald-700',
                // The open tab: forest green text over a champagne gold line.
                selected ? 'border-gold-500 text-zinc-900' : 'border-transparent text-zinc-600 hover:border-zinc-300 hover:text-zinc-900',
              )}
            >
              {tab.label}
              {tab.count !== undefined && <span className="ml-1.5 rounded-full bg-zinc-100 px-1.5 text-xs text-zinc-600 tabular-nums">{tab.count}</span>}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${value}`} tabIndex={0} className="pt-5 focus-visible:outline-2 focus-visible:outline-emerald-700">
        {children}
      </div>
    </div>
  );
}
