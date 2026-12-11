// The search icon.
import { Search } from 'lucide-react';
// The labelled text input of the kit.
import TextField from '@/components/staff/TextField';

/**
 * A search box with an icon. The label is for screen readers (the placeholder says what to type).
 * defaultValue + onChange: the page keeps the value in the address, so the field is not controlled.
 */
export default function SearchField({ label, placeholder, defaultValue, onChange, className }) {
  return (
    <div className={className ? `relative ${className}` : 'relative'}>
      <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-zinc-400" aria-hidden="true" />
      <TextField aria-label={label} type="search" placeholder={placeholder} inputClassName="pl-9" defaultValue={defaultValue} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}
