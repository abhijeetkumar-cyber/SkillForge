// useSearchParams reads and changes the query string of the address.
import { useSearchParams } from 'react-router';

/**
 * Keep a page's filters in the address (?search=&status=...), so a refresh or a shared link
 * shows the same list. defaults: { search: '', status: '' } names the filters and their empty values.
 * Returns [filters, setFilter(key, value)]. An empty value removes the key from the address.
 */
export default function useUrlFilters(defaults) {
  const [params, setParams] = useSearchParams();
  // The value of each filter: the address, or the default.
  const filters = Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, params.get(key) ?? value]));

  /** Change one filter. replace: no new history entry for each letter typed. */
  function setFilter(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  return [filters, setFilter];
}
