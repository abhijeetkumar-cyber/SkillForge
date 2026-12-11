// The field frame.
import StaffField from '@/components/staff/StaffField';
// cn joins class names.
import { cn } from '@/lib/cn';

/**
 * A labelled select. options: [{ value, label }]. placeholder: an empty first option.
 *   <SelectField label="Category" options={...} placeholder="Choose a category" {...register('categoryId')} />
 */
export default function SelectField({ id, label, hint, error, required, options, placeholder, className, inputClassName, ref, ...props }) {
  return (
    <StaffField id={id} label={label} hint={hint} error={error} required={required} className={className}>
      {(control) => (
        <select ref={ref} {...control} {...props} className={cn('sfield', inputClassName)}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </StaffField>
  );
}
