/** The message of an empty list, with an optional action (a button or a link). */
export default function EmptyMessage({ title, children, action }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <p className="text-sm font-medium text-zinc-900">{title}</p>
      {children && <p className="max-w-md text-sm text-zinc-600">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
