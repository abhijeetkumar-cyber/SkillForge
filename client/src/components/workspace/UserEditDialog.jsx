// useEffect fills the form when the person's data arrives; useRef remembers who was filled in.
import { useEffect, useRef } from 'react';
// useQuery loads the person and the options; useMutation saves; useQueryClient refreshes the lists.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// The form state and the schema bridge.
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The plain kit.
import { ErrorMessage, FormError, LoadingState, SelectField, StaffButton, StaffDialog, TextField, staffToast } from '@/components/staff';
// The role values and their words.
import { ROLE_LABELS, ROLES } from '@/constants/roles';
// The query keys of the workspace.
import { wsKeys } from '@/lib/workspaceKeys';
// The schema the service checks too.
import { updateUserSchema } from '@/schemas/adminSchemas';
// The services: the user list (one row is the person), managers and trainers, departments.
import { listUsers, updateUser } from '@/services/adminUserService';
import { listDepartmentDetails } from '@/services/organisationService';
import { listManagers, listTrainers } from '@/services/userService';

// The options of the role select, in the order of the app.
const ROLE_OPTIONS = [ROLES.EMPLOYEE, ROLES.MANAGER, ROLES.TRAINER, ROLES.ADMIN].map((role) => ({ value: role, label: ROLE_LABELS[role] }));
// The id of the form, so the Save button in the footer can send it.
const FORM_ID = 'user-edit-form';

/** The form values of one admin user row (empty strings for the empty selects). */
function toFormValues(person) {
  return {
    name: person.name,
    jobTitle: person.jobTitle,
    employeeId: person.employeeId ?? '',
    role: person.role,
    departmentId: person.department?.id ?? '',
    managerId: person.manager?.id ?? '',
    trainerId: person.trainer?.id ?? '',
  };
}

/**
 * Edit a user (admin): name, job title, employee ID, role, department, manager and trainer.
 * userId: the person to edit (null closes the dialog). The person's row comes from the user list,
 * so the dialog works from every page (users, trainers, managers).
 * A trainee needs a manager; only a trainee has a trainer. The service checks the team rules
 * (a manager with a team or a trainer with trainees cannot change role) and answers 409.
 */
export default function UserEditDialog({ userId, onClose }) {
  const queryClient = useQueryClient();
  const open = Boolean(userId);
  // Every user (the admin list without filters); the person is one row of it.
  const users = useQuery({ queryKey: wsKeys.users({}), queryFn: () => listUsers({}), enabled: open });
  // The options of the selects.
  const departments = useQuery({ queryKey: wsKeys.departments, queryFn: listDepartmentDetails, enabled: open });
  const managers = useQuery({ queryKey: wsKeys.managers, queryFn: listManagers, enabled: open });
  const trainers = useQuery({ queryKey: wsKeys.trainers, queryFn: listTrainers, enabled: open });
  const person = users.data?.items.find((row) => row.id === userId) ?? null;

  const { register, handleSubmit, control, reset, setError, formState } = useForm({
    resolver: zodResolver(updateUserSchema),
    mode: 'onTouched',
    defaultValues: { name: '', jobTitle: '', employeeId: '', role: ROLES.EMPLOYEE, departmentId: '', managerId: '', trainerId: '' },
  });
  const { errors } = formState;
  // The chosen role decides which fields show.
  const role = useWatch({ control, name: 'role' });

  // The id of the person the form was filled with, so a list refresh does not wipe what the admin typed.
  const filledId = useRef(null);
  // Fill the form once the person is known (and again when another person opens).
  useEffect(() => {
    if (person && filledId.current !== person.id) {
      filledId.current = person.id;
      reset(toFormValues(person));
    }
    // Closed: the next open fills the form again.
    if (!userId) filledId.current = null;
  }, [person, userId, reset]);

  const save = useMutation({
    mutationFn: (values) => updateUser(userId, values),
    onSuccess: (saved) => {
      // Every workspace list may show this person.
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      staffToast.success(`${saved.name} was saved.`);
      onClose();
    },
    onError: (error) => {
      // A field error goes to its field; anything else above the form.
      if (error.field) setError(error.field, { type: 'server', message: error.message });
      else setError('root.server', { type: 'server', message: error.message });
    },
  });

  /** Close and forget a failed try. */
  function close() {
    save.reset();
    onClose();
  }

  const isTraineeRole = role === ROLES.EMPLOYEE;
  // The managers to choose from: never the person themself.
  const managerOptions = (managers.data?.items ?? []).filter((item) => item.id !== userId).map((item) => ({ value: item.id, label: item.name }));
  const trainerOptions = (trainers.data?.items ?? []).map((item) => ({ value: item.id, label: item.name }));
  const departmentOptions = (departments.data?.items ?? []).map((item) => ({ value: item.id, label: item.name }));
  const loading = users.isPending || departments.isPending || managers.isPending || trainers.isPending;
  const failed = users.error || departments.error || managers.error || trainers.error;

  return (
    <StaffDialog
      open={open}
      onClose={close}
      size="lg"
      title={person ? `Edit ${person.name}` : 'Edit user'}
      description={person ? person.email : undefined}
      footer={
        <>
          <StaffButton variant="secondary" onClick={close} disabled={save.isPending}>Cancel</StaffButton>
          <StaffButton type="submit" form={FORM_ID} loading={save.isPending} disabled={!person}>Save changes</StaffButton>
        </>
      }
    >
      {open && loading && <LoadingState label="Loading the user…" />}
      {open && failed && <ErrorMessage error={failed} onRetry={() => [users, departments, managers, trainers].forEach((query) => query.refetch())} />}
      {open && !loading && !failed && !person && <p className="text-sm text-zinc-700">This user does not exist any more.</p>}
      {person && !loading && !failed && (
        // A trainee row's manager is cleared when the role changes away from trainee: the schema allows null.
        <form
          id={FORM_ID}
          noValidate
          onSubmit={handleSubmit((values) => save.mutate({ ...values, trainerId: values.role === ROLES.EMPLOYEE ? values.trainerId : null }))}
          className="space-y-4"
        >
          <FormError message={errors.root?.server?.message} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField label="Full name" required autoComplete="off" error={errors.name?.message} {...register('name')} />
            <TextField label="Job title" required autoComplete="off" error={errors.jobTitle?.message} {...register('jobTitle')} />
            <TextField label="Employee ID" required hint="Format SF-1234." autoComplete="off" error={errors.employeeId?.message} {...register('employeeId')} />
            <SelectField label="Role" required options={ROLE_OPTIONS} hint="A manager with a team or a trainer with trainees keeps the role until they are moved." error={errors.role?.message} {...register('role')} />
            <SelectField label="Department" required placeholder="Choose a department" options={departmentOptions} error={errors.departmentId?.message} {...register('departmentId')} />
            <SelectField
              label="Manager"
              required={isTraineeRole}
              placeholder={isTraineeRole ? 'Choose a manager' : 'No manager'}
              options={managerOptions}
              hint={isTraineeRole ? 'Every trainee needs a manager.' : 'Optional for staff.'}
              error={errors.managerId?.message}
              {...register('managerId')}
            />
            {/* Only a trainee has a trainer. */}
            {isTraineeRole && (
              <SelectField label="Trainer" placeholder="No trainer yet" options={trainerOptions} hint="The trainer teaches and reviews this trainee." error={errors.trainerId?.message} {...register('trainerId')} />
            )}
          </div>
        </form>
      )}
    </StaffDialog>
  );
}
