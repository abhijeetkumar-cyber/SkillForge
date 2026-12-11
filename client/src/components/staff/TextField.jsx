// The field frame.
import StaffField from '@/components/staff/StaffField';
// cn joins class names.
import { cn } from '@/lib/cn';

/** A labelled text input for react-hook-form: <TextField label="Title" error={errors.title?.message} {...register('title')} />. */
export default function TextField({ id, label, hint, error, required, className, inputClassName, ref, ...props }) {
  return (
    <StaffField id={id} label={label} hint={hint} error={error} required={required} className={className}>
      {(control) => <input ref={ref} {...control} {...props} className={cn('sfield', inputClassName)} />}
    </StaffField>
  );
}
