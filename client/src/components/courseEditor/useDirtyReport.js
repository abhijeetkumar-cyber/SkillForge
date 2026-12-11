// useEffect tells the parent when the form changes.
import { useEffect } from 'react';

/** Tell the editor page whether this form has unsaved changes (it asks before leaving). Reports "clean" on unmount. */
export default function useDirtyReport(isDirty, onDirtyChange) {
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);
}
