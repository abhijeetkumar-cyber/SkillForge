// The plain kit.
import { EmptyMessage, Panel, Tag, table } from '@/components/staff';
// The material words.
import { MATERIAL_KIND_LABELS } from '@/constants/courses';
// Sizes and dates in words.
import { formatBytes } from '@/lib/formatBytes';
import { formatDate } from '@/lib/dates';

/** Every material of the course in one table. A click on the item opens it in the editor. */
export default function AllMaterialsView({ data, onSelect }) {
  const rows = data.modules.flatMap((module) => module.activities.flatMap((activity) => activity.materials.map((material) => ({ module, activity, material }))));
  return (
    <Panel title={`All materials (${rows.length})`} description="Open an item to add, replace, reorder or delete its materials." padded={false}>
      {rows.length === 0 ? (
        <EmptyMessage title="No materials yet.">Open a lesson or an assessment and use “Add material”.</EmptyMessage>
      ) : (
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>Material</th>
                <th className={table.th}>Type</th>
                <th className={table.th}>File</th>
                <th className={table.th}>Item</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ module, activity, material }) => (
                <tr key={material.id} className={table.row}>
                  <td className={table.td}>
                    <p className="font-medium">{material.title}</p>
                    {material.description && <p className="text-xs text-zinc-500">{material.description}</p>}
                  </td>
                  <td className={table.td}><Tag>{MATERIAL_KIND_LABELS[material.kind]}</Tag></td>
                  <td className={`${table.td} text-xs text-zinc-600`}>
                    {material.file ? `${material.file.name} · ${formatBytes(material.file.size)} · ${formatDate(material.file.uploadedAt)}` : material.url ?? 'Note'}
                  </td>
                  <td className={table.td}>
                    <button type="button" onClick={() => onSelect(`activity:${activity.id}`)} className="text-left text-emerald-800 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-emerald-700">
                      {activity.title}
                    </button>
                    <p className="text-xs text-zinc-500">{module.title}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

