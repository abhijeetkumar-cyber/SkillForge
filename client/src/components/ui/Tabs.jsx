// useId makes unique ids, useRef holds values that survive re-renders, useState remembers the chosen tab.
import { useId, useRef, useState } from 'react';
// cn joins CSS class names and lets later Tailwind classes win over earlier ones.
import { cn } from '@/lib/cn';

/**
 * Accessible tabs (WAI-ARIA tabs pattern).
 * Only the selected tab is in the Tab order. Arrow keys, Home and End move between tabs.
 *
 * Uncontrolled: <Tabs label="Course" tabs={tabs} defaultValue="overview" />
 * Controlled:   <Tabs label="Course" tabs={tabs} value={tab} onChange={setTab} />
 *
 * tabs = [{ id: 'overview', label: 'Overview', content: <p>...</p>, icon?, count?, disabled? }]
 *
 * "Uncontrolled" means Tabs remembers the chosen tab itself.
 * "Controlled" means the parent remembers it and passes it in as value.
 *
 * Props:
 *   tabs:           the list of tabs (see above).
 *   value:          the chosen tab id, when the parent controls it.
 *   defaultValue:   the tab to show first, when Tabs controls itself.
 *   onChange:       called with the new tab id when the user picks a tab.
 *   label:          a name for the whole tab row, read by screen readers.
 *   className:      extra classes for the wrapper.
 *   panelClassName: extra classes for the content panel.
 */
export default function Tabs({ tabs, value, defaultValue, onChange, label, className, panelClassName }) {
  // A unique prefix, so the ids of two Tabs on the same page never clash.
  const baseId = useId();
  // A Map from tab id to the real <button> element, so we can move keyboard focus to a tab.
  const tabRefs = useRef(new Map());
  // Our own memory of the chosen tab. Starts at defaultValue, or the first tab if none was given.
  // "?." stops an error if the tabs list is empty.
  const [internalValue, setInternalValue] = useState(defaultValue ?? tabs[0]?.id);

  // If the parent passed a value, the parent is in charge.
  const isControlled = value !== undefined;
  // Find the chosen tab object. Fall back to the first tab if the id matches nothing.
  const activeTab = tabs.find((tab) => tab.id === (isControlled ? value : internalValue)) ?? tabs[0];
  // The tabs the user is allowed to pick. The arrow keys skip disabled tabs.
  const enabledTabs = tabs.filter((tab) => !tab.disabled);

  // Small helpers that build the id of a tab button and of its panel.
  const tabId = (id) => `${baseId}-tab-${id}`;
  const panelId = (id) => `${baseId}-panel-${id}`;

  // Pick a tab.
  function selectTab(id) {
    // Update our own memory, but only when we are in charge.
    if (!isControlled) setInternalValue(id);
    // Tell the parent. "?.()" calls onChange only if it was passed.
    onChange?.(id);
  }

  // Keyboard support for the tab row, as the WAI-ARIA tabs pattern describes.
  function handleKeyDown(event) {
    // Nothing to move to if every tab is disabled.
    if (enabledTabs.length === 0) return;
    // Where the chosen tab sits in the enabled list.
    const index = enabledTabs.findIndex((tab) => tab.id === activeTab?.id);
    // The tab we will move to. Set in the switch below.
    let nextTab;

    // Decide by the key that was pressed.
    switch (event.key) {
      // Right arrow: the next tab. "%" wraps from the last tab back to the first.
      case 'ArrowRight':
        nextTab = enabledTabs[(index + 1) % enabledTabs.length];
        break;
      // Left arrow: the previous tab. Adding the length first wraps from the first tab to the last.
      case 'ArrowLeft':
        nextTab = enabledTabs[(index - 1 + enabledTabs.length) % enabledTabs.length];
        break;
      // Home: the first tab.
      case 'Home':
        nextTab = enabledTabs[0];
        break;
      // End: the last tab.
      case 'End':
        nextTab = enabledTabs[enabledTabs.length - 1];
        break;
      // Any other key: do nothing, and let the browser handle it as normal.
      default:
        return;
    }

    // Stop the browser's own action for this key, like scrolling the page.
    event.preventDefault();
    // Show the new tab.
    selectTab(nextTab.id);
    // Move keyboard focus to the new tab button.
    tabRefs.current.get(nextTab.id)?.focus();
  }

  // The wrapper around the tab row and the panel.
  return (
    <div className={className}>
      {/* The row of tabs. */}
      {/* role="tablist" tells screen readers this is a group of tabs, and aria-label names the group. */}
      {/* onKeyDown catches the arrow keys while any tab has focus. */}
      {/* overflow-x-auto lets the row scroll sideways on small screens. The inset shadow draws */}
      {/* a thin grey line along the bottom, under the tabs. */}
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={handleKeyDown}
        className="flex gap-2 overflow-x-auto pb-1.5"
      >
        {/* Make one button per tab. */}
        {tabs.map((tab) => {
          // Is this the chosen tab?
          const isSelected = tab.id === activeTab?.id;
          // Copy the icon into a capitalised variable so JSX can render it.
          const Icon = tab.icon;

          // One tab button.
          // key helps React track each tab in the list.
          // The ref callback stores this button in the Map. In React 19 a ref callback can
          // return a cleanup function, which removes the button from the Map when it leaves the page.
          // role="tab" tells screen readers this button is a tab.
          // aria-selected says whether it is the chosen tab.
          // aria-controls points at the panel this tab shows (only the chosen tab has a panel in the page).
          // tabIndex 0 puts only the chosen tab in the Tab key order. The others get -1,
          // so one Tab press jumps past the whole row, and the arrow keys move inside it.
          // The classes: a row with a 2px bottom border used as the "chosen" underline,
          // an inner focus outline for keyboard users, a faded look when disabled,
          // and brand colours for the chosen tab or grey with a hover effect for the others.
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabRefs.current.set(tab.id, node);
                return () => tabRefs.current.delete(tab.id);
              }}
              type="button"
              role="tab"
              id={tabId(tab.id)}
              aria-selected={isSelected}
              aria-controls={isSelected ? panelId(tab.id) : undefined}
              tabIndex={isSelected ? 0 : -1}
              disabled={tab.disabled}
              onClick={() => selectTab(tab.id)}
              className={cn(
                'inline-flex shrink-0 items-center gap-2 rounded-full border-2 px-3.5 py-1.5 font-display text-sm font-semibold whitespace-nowrap transition-[background-color,border-color,color] duration-150',
                'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600',
                'disabled:cursor-not-allowed disabled:opacity-50',
                isSelected
                  ? 'border-ink bg-sun-300 text-ink shadow-[0_3px_0_0_var(--color-ink)]'
                  : 'border-transparent bg-paper/70 text-slate-700 hover:border-ink/40 hover:text-ink',
              )}
            >
              {/* The optional icon, hidden from screen readers. */}
              {Icon && <Icon className="size-4" aria-hidden="true" />}
              {/* The tab text. */}
              {tab.label}
              {/* An optional number bubble, like the number of lessons. */}
              {/* "!== undefined" so a count of 0 is still shown. */}
              {/* tabular-nums gives every digit the same width. */}
              {tab.count !== undefined && (
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-xs tabular-nums',
                    isSelected ? 'bg-paper text-ink' : 'bg-slate-100 text-slate-600',
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* The content of the chosen tab. */}
      {/* role="tabpanel" tells screen readers this is a tab's content, and aria-labelledby */}
      {/* names it with its tab button. tabIndex 0 lets keyboard users Tab into the panel, */}
      {/* and focus-ring shows an outline when they do. */}
      {activeTab && (
        <div
          role="tabpanel"
          id={panelId(activeTab.id)}
          aria-labelledby={tabId(activeTab.id)}
          tabIndex={0}
          className={cn('focus-ring rounded-lg pt-5', panelClassName)}
        >
          {activeTab.content}
        </div>
      )}
    </div>
  );
}
