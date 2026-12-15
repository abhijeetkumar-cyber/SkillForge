// The shared file field with a drop area (src/components/ui/FilePicker.jsx).
import FilePicker from '@/components/ui/FilePicker';

/**
 * The file field of the workspace: the shared FilePicker in the staff look (square corners, the
 * zinc and emerald classes that staff-ui maps to the workspace palette, no motion).
 * It takes every prop of FilePicker; see that file.
 */
export default function StaffFilePicker(props) {
  return <FilePicker look="staff" {...props} />;
}
