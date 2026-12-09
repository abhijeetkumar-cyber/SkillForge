// Icons from the lucide-react icon set: a magnifying glass and an X.
import { Search, X } from 'lucide-react';
// Shared UI building blocks: a button, a text input and a select.
import { Button, Input, Select } from '@/components/ui';
// The list of topics, the readable type names, and the list of resource types.
import { RESOURCE_TOPICS, RESOURCE_TYPE_LABELS, RESOURCE_TYPES } from '@/constants/resources';
// cn joins CSS class names and skips empty ones.
import { cn } from '@/lib/cn';

// The options of the "Topic" select. The first option, with an empty value, means "no topic filter".
// "..." (spread) adds all topic options after it.
const TOPIC_OPTIONS = [{ value: '', label: 'All topics' }, ...RESOURCE_TOPICS.map(({ id, label }) => ({ value: id, label }))];

// The options of the "Type" select: "All types" first, then every type except uploaded videos.
const TYPE_OPTIONS = [
  { value: '', label: 'All types' },
  // Object.values gives an array of all type values.
  ...Object.values(RESOURCE_TYPES)
    // Uploaded videos are not built yet, so leave that type out.
    .filter((type) => type !== RESOURCE_TYPES.VIDEO)
    // Turn each type into a { value, label } option.
    .map((type) => ({ value: type, label: RESOURCE_TYPE_LABELS[type] })),
];

/**
 * Search box and two selects. The page keeps the values; this component only
 * shows them and reports changes: onChange({ ...filters, topicId: 'ai-data' }).
 */
// filters: the current values { search, topicId, resourceType }.
// onChange: called with the new filters. onClear: resets all filters.
// isFiltered: true when any filter is set. className: extra CSS classes from the parent.
export default function ResourceFilters({ filters, onChange, onClear, isFiltered, className }) {
  // Builds a change handler for one field.
  // update('search') returns a function that copies all filters and replaces only "search"
  // with the new value from the input. [name] uses the value of name as the key.
  function update(name) {
    return (event) => onChange({ ...filters, [name]: event.target.value });
  }

  // A responsive grid: 2 columns on small screens, 4 columns on large screens.
  // cn() adds the parent's classes at the end.
  return (
    <div className={cn('grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto] lg:items-end', className)}>
      {/* The search box. value and onChange make it a "controlled" input: */}
      {/* the page keeps the value, and every key press reports the new value. */}
      {/* It takes the full width on small screens and one column on large screens. */}
      <Input
        label="Search"
        type="search"
        leftIcon={Search}
        placeholder="Title, website or description"
        value={filters.search}
        onChange={update('search')}
        className="sm:col-span-2 lg:col-span-1"
      />
      {/* The topic filter. */}
      <Select label="Topic" options={TOPIC_OPTIONS} value={filters.topicId} onChange={update('topicId')} />
      {/* The type filter. */}
      <Select label="Type" options={TYPE_OPTIONS} value={filters.resourceType} onChange={update('resourceType')} />
      {/* Clears every filter. It is disabled when no filter is set, because there is nothing to clear. */}
      <Button variant="ghost" leftIcon={X} onClick={onClear} disabled={!isFiltered} className="sm:justify-self-start">
        Clear filters
      </Button>
    </div>
  );
}
