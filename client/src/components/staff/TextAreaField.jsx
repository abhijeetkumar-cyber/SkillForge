// The field frame.
import StaffField from '@/components/staff/StaffField';
// cn joins class names.
import { cn } from '@/lib/cn';

/** A labelled text area: <TextAreaField label="Description" rows={4} {...register('description')} />. */
export default function TextAreaField({ id, label, hint, error, required, rows = 4, className, inputClassName, ref, ...props }) {
  return (
    <StaffField id={id} label={label} hint={hint} error={error} required={required} className={className}>
      {(control) => <textarea ref={ref} rows={rows} {...control} {...props} className={cn('sfield resize-y', inputClassName)} />}
    </StaffField>
  );
}
