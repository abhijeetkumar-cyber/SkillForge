// useState keeps the chosen trainer, the note and the error.
import { useState } from 'react';
// useQuery loads the trainers; useMutation saves the choice.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// The plain kit.
import { ErrorMessage, FormError, LoadingState, SelectField, StaffButton, StaffDialog, TextAreaField, staffToast } from '@/components/staff';
// The query keys.
import { queryKeys } from '@/lib/queryClient';
import { wsKeys } from '@/lib/workspaceKeys';
// The trainer list and the save call.
import { assignTrainer, listTrainers } from '@/services/userService';

/**
 * Assign or change a trainee's trainer, with an optional instruction for the trainer
 * ("Focus on React testing first"). Managers (their team) and admins use it; the service checks.
 * trainee: { id, name, trainer: { id, name } | null }.
 */
export default function AssignTrainerDialog({ open, trainee, currentInstruction = '', onClose }) {
  const queryClient = useQueryClient();
  // The chosen trainer id (the current trainer at first) and the note.
  const [trainerId, setTrainerId] = useState(trainee.trainer?.id ?? '');
  const [instruction, setInstruction] = useState(currentInstruction);
  // A field error from the form check or the service.
  const [fieldError, setFieldError] = useState(null);
  const trainers = useQuery({ queryKey: queryKeys.trainers, queryFn: listTrainers, enabled: open });
  const save = useMutation({
    mutationFn: () => assignTrainer(trainee.id, trainerId, instruction),
    onSuccess: (answer) => {
      // Every workspace list and the profile show the new trainer.
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.profile(trainee.id) });
      staffToast.success(answer.previousTrainer ? `${answer.trainer.name} replaces ${answer.previousTrainer.name} as trainer.` : `${answer.trainer.name} is now the trainer.`);
      onClose();
    },
    onError: (error) => setFieldError(error.field ? { field: error.field, message: error.message } : { field: null, message: error.message }),
  });

  /** Check the choice, then save. */
  function handleSubmit(event) {
    event.preventDefault();
    if (!trainerId) {
      setFieldError({ field: 'trainerId', message: 'Choose a trainer.' });
      return;
    }
    if (instruction.trim().length > 500) {
      setFieldError({ field: 'instruction', message: 'Use 500 characters or fewer.' });
      return;
    }
    setFieldError(null);
    save.mutate();
  }

  // The options: name, and how many trainees each trainer has now.
  const options = (trainers.data?.items ?? []).map((trainer) => ({ value: trainer.id, label: `${trainer.name} (${trainer.traineeCount} trainees)` }));
  const formId = `assign-trainer-${trainee.id}`;
  return (
    <StaffDialog
      open={open}
      onClose={onClose}
      title={trainee.trainer ? `Change the trainer of ${trainee.name}` : `Assign a trainer to ${trainee.name}`}
      description={trainee.trainer ? `Now: ${trainee.trainer.name}. The courses and the learning path stay as they are.` : 'The trainer reviews the work and can edit the learning path.'}
      footer={
        <>
          <StaffButton variant="secondary" onClick={onClose}>Cancel</StaffButton>
          <StaffButton type="submit" form={formId} loading={save.isPending} disabled={!trainers.data}>
            Save trainer
          </StaffButton>
        </>
      }
    >
      {trainers.isPending && <LoadingState label="Loading the trainers…" />}
      {trainers.isError && <ErrorMessage error={trainers.error} onRetry={() => trainers.refetch()} />}
      {trainers.data && (
        <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-4">
          <SelectField
            label="Trainer"
            required
            placeholder="Choose a trainer"
            options={options}
            value={trainerId}
            onChange={(event) => setTrainerId(event.target.value)}
            error={fieldError?.field === 'trainerId' ? fieldError.message : undefined}
          />
          <TextAreaField
            label="Instruction for the trainer"
            hint="Optional. For example: what to focus on first. The trainer sees it on the trainee's profile."
            rows={3}
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            error={fieldError?.field === 'instruction' ? fieldError.message : undefined}
          />
          <FormError message={fieldError && !fieldError.field ? fieldError.message : null} />
        </form>
      )}
    </StaffDialog>
  );
}
