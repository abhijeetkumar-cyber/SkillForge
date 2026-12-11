// useEffect fills the form; useState keeps the open dialogs.
import { useEffect, useState } from 'react';
// useQuery loads the departments; useMutation saves or deletes one.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// The form state and the schema bridge.
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The icons.
import { Pencil, Plus, Trash2 } from 'lucide-react';
// The plain kit.
import {
  ConfirmDialog,
  EmptyMessage,
  ErrorMessage,
  FormError,
  LoadingState,
  PageHeader,
  Panel,
  StaffButton,
  StaffDialog,
  TextAreaField,
  TextField,
  staffToast,
  table,
} from '@/components/staff';
// cn joins class names.
import { cn } from '@/lib/cn';
// The query keys of the workspace.
import { wsKeys } from '@/lib/workspaceKeys';
// The schema the service checks too.
import { departmentSchema } from '@/schemas/adminSchemas';
// The organisation service.
import { createDepartment, deleteDepartment, listDepartmentDetails, updateDepartment } from '@/services/organisationService';

// The id of the form, so the footer button can send it.
const FORM_ID = 'department-form';

/**
 * Add or rename a department. department: the row to edit, or null to add a new one.
 * open: show the dialog. The service answers 409 when another department has the name.
 */
function DepartmentDialog({ open, department, onClose }) {
  const queryClient = useQueryClient();
  const { register, handleSubmit, reset, setError, formState } = useForm({ resolver: zodResolver(departmentSchema), mode: 'onTouched', defaultValues: { name: '', description: '' } });
  const { errors } = formState;

  // Fill the form each time the dialog opens.
  useEffect(() => {
    if (open) reset({ name: department?.name ?? '', description: department?.description ?? '' });
  }, [open, department, reset]);

  const save = useMutation({
    mutationFn: (values) => (department ? updateDepartment(department.id, values) : createDepartment(values)),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      staffToast.success(department ? `${saved.name} was saved.` : `${saved.name} was added.`);
      onClose();
    },
    onError: (error) => {
      if (error.field) setError(error.field, { type: 'server', message: error.message });
      else setError('root.server', { type: 'server', message: error.message });
    },
  });

  /** Close and forget a failed try. */
  function close() {
    save.reset();
    onClose();
  }

  return (
    <StaffDialog
      open={open}
      onClose={close}
      title={department ? `Edit ${department.name}` : 'Add department'}
      footer={
        <>
          <StaffButton variant="secondary" onClick={close} disabled={save.isPending}>Cancel</StaffButton>
          <StaffButton type="submit" form={FORM_ID} loading={save.isPending}>{department ? 'Save changes' : 'Add department'}</StaffButton>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={handleSubmit((values) => save.mutate(values))} className="space-y-4">
        <FormError message={errors.root?.server?.message} />
        <TextField label="Name" required autoComplete="off" error={errors.name?.message} {...register('name')} />
        <TextAreaField label="Description" rows={3} hint="Optional. What the department does." error={errors.description?.message} {...register('description')} />
      </form>
    </StaffDialog>
  );
}

/**
 * Departments (/workspace/departments, admin): every department with its people, trainees and
 * managers. Add, rename and delete. Delete works only when nothing uses the department (409 says what does).
 */
export default function DepartmentsPage() {
  const queryClient = useQueryClient();
  // The dialog: closed (null), add ({ department: null }) or edit ({ department }).
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const query = useQuery({ queryKey: wsKeys.departments, queryFn: listDepartmentDetails });

  const remove = useMutation({
    mutationFn: (id) => deleteDepartment(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      staffToast.success(`${deleteTarget?.name ?? 'The department'} was deleted.`);
      setDeleteTarget(null);
    },
  });

  /** Close the delete question and forget a failed try. */
  function closeDelete() {
    remove.reset();
    setDeleteTarget(null);
  }

  return (
    <div className="space-y-6">
      <title>Departments | SkillForge</title>
      <PageHeader
        title="Departments"
        description="Every person belongs to one department. Library resources and invites use them too."
        actions={<StaffButton leftIcon={Plus} onClick={() => setEditing({ department: null })}>Add department</StaffButton>}
      />
      <Panel padded={false}>
        {query.isPending && <LoadingState label="Loading departments…" />}
        {query.isError && (
          <div className="p-4">
            <ErrorMessage error={query.error} onRetry={() => query.refetch()} />
          </div>
        )}
        {query.data && query.data.items.length === 0 && <EmptyMessage title="No departments yet.">Add the first department.</EmptyMessage>}
        {query.data && query.data.items.length > 0 && (
          <div className={table.wrap}>
            <table className={cn(table.table, 'min-w-[48rem]')}>
              <caption className="sr-only">Departments ({query.data.items.length})</caption>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Department</th>
                  <th scope="col" className={`${table.th} text-right`}>Active people</th>
                  <th scope="col" className={`${table.th} text-right`}>Trainees</th>
                  <th scope="col" className={table.th}>Managers</th>
                  <th scope="col" className={`${table.th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((department) => (
                  <tr key={department.id} className={table.row}>
                    <td className={table.td}>
                      <span className="font-medium text-zinc-900">{department.name}</span>
                      {department.description && <p className="text-xs text-zinc-500">{department.description}</p>}
                    </td>
                    <td className={`${table.td} text-right tabular-nums`}>{department.userCount}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{department.traineeCount}</td>
                    <td className={table.td}>{department.managers.length > 0 ? department.managers.map((manager) => manager.name).join(', ') : '—'}</td>
                    <td className={table.td}>
                      <div className="flex justify-end gap-1.5">
                        <StaffButton variant="secondary" size="sm" leftIcon={Pencil} onClick={() => setEditing({ department })} aria-label={`Edit ${department.name}`}>
                          Edit
                        </StaffButton>
                        <StaffButton variant="danger" size="sm" leftIcon={Trash2} onClick={() => setDeleteTarget(department)} aria-label={`Delete ${department.name}`}>
                          Delete
                        </StaffButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <DepartmentDialog open={Boolean(editing)} department={editing?.department ?? null} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name}?`}
        confirmLabel="Delete department"
        danger
        busy={remove.isPending}
        error={remove.error?.message}
        onConfirm={() => remove.mutate(deleteTarget.id)}
        onClose={closeDelete}
      >
        <p>Only a department that no person, invite or resource uses can be deleted.</p>
      </ConfirmDialog>
    </div>
  );
}
