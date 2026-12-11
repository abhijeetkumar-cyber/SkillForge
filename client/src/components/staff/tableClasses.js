/**
 * The classes of the plain staff tables, so every table looks the same:
 *   <div className={table.wrap}><table className={table.table}><thead><tr><th className={table.th}>...
 * wrap: the table scrolls sideways on small screens instead of making the page wider. relative: screen reader
 *   labels (absolute) in the rows stay inside the scroll box; without it they made the page 920px wide at 360px.
 */
export const table = {
  wrap: 'relative overflow-x-auto',
  table: 'w-full min-w-[44rem] border-collapse text-left text-sm',
  th: 'border-b border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs font-medium tracking-wide text-zinc-600 uppercase',
  td: 'border-b border-zinc-100 px-4 py-3 align-middle text-zinc-800',
  row: 'hover:bg-zinc-50',
};
