// useState keeps whether the "Add resource" dialog is open.
import { useState } from 'react';
// useQuery loads the list; keepPreviousData keeps the old rows while the filters change.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
// The add icon.
import { FilePlus } from 'lucide-react';
// The plain kit.
import { EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, SearchField, SelectField, StaffButton } from '@/components/staff';
// The add and edit dialog, and the table.
import TraineeResourceDialog from '@/components/workspace/TraineeResourceDialog';
import TraineeResourceTable from '@/components/workspace/TraineeResourceTable';
// The filters in the address.
import useUrlFilters from '@/hooks/useUrlFilters';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The kinds of a trainee resource.
import { TRAINEE_RESOURCE_KINDS } from '@/schemas/traineeResourceSchemas';
// The staff list of trainee resources.
import { listManagedTraineeResources } from '@/services/traineeResourceService';

// The options of the kind filter.
const KIND_OPTIONS = TRAINEE_RESOURCE_KINDS.map((item) => ({ value: item.id, label: item.label }));

/**
 * Resources (/workspace/resources): every resource added to the profiles of the viewer's trainees
 * (PDF files, video links, external links), with search and filters. "Add resource" picks the
 * trainee first. Course lessons and their materials are in the course builder, not here.
 */
export default function ResourcesPage() {
  const [filters, setFilter] = useUrlFilters({ search: '', traineeId: '', kind: '' });
  const [adding, setAdding] = useState(false);
  const query = useQuery({ queryKey: wsKeys.resources(filters), queryFn: () => listManagedTraineeResources(filters), placeholderData: keepPreviousData });
  const trainees = query.data?.trainees ?? [];

  return (
    <div className="space-y-6">
      <title>Resources | SkillForge</title>
      <PageHeader
        title="Resources"
        description="PDFs and links you added to trainee profiles. Each trainee sees their own resources on their Resources page."
        actions={trainees.length > 0 && <StaffButton leftIcon={FilePlus} onClick={() => setAdding(true)}>Add resource</StaffButton>}
      />
      <Panel padded={false}>
        <div className="grid grid-cols-1 gap-3 border-b border-zinc-200 p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <SearchField label="Search resources" placeholder="Search by title, description or trainee" defaultValue={filters.search} onChange={(value) => setFilter('search', value)} />
          <SelectField aria-label="Trainee" placeholder="All trainees" options={trainees.map((person) => ({ value: person.id, label: person.name }))} value={filters.traineeId} onChange={(event) => setFilter('traineeId', event.target.value)} />
          <SelectField aria-label="Kind" placeholder="All kinds" options={KIND_OPTIONS} value={filters.kind} onChange={(event) => setFilter('kind', event.target.value)} />
        </div>
        {query.isPending && <LoadingState label="Loading the resources…" />}
        {query.isError && <div className="p-4"><ErrorMessage error={query.error} onRetry={() => query.refetch()} /></div>}
        {query.data && query.data.items.length === 0 && (
          <EmptyMessage title="No resources yet." action={trainees.length > 0 && <StaffButton leftIcon={FilePlus} onClick={() => setAdding(true)}>Add resource</StaffButton>}>
            Add a PDF, a video link or a web page for one trainee.
          </EmptyMessage>
        )}
        {query.data && query.data.items.length > 0 && <TraineeResourceTable items={query.data.items} showTrainee />}
      </Panel>
      {adding && <TraineeResourceDialog open trainees={trainees} traineeId={filters.traineeId} onClose={() => setAdding(false)} />}
    </div>
  );
}
