// The toast library the app already uses.
import toast from 'react-hot-toast';

// The plain look of a staff toast in the workspace colours (the global look is the cartoon one).
// The toasts show outside the staff page, so they take the colours here, not from staff-ui.
// The colours are tokens (index.css), so a toast has the workspace palette.
const STYLE = {
  background: '#ffffff',
  color: 'var(--color-forest-900)',
  border: '1px solid var(--color-line)',
  boxShadow: '0 4px 12px color-mix(in oklab, var(--color-forest-950) 8%, transparent)',
  borderRadius: '0.5rem',
  fontFamily: 'var(--font-sans)',
};

/** Short success and error messages in the staff look. */
export const staffToast = {
  success: (message) => toast.success(message, { style: STYLE, iconTheme: { primary: 'var(--color-forest-700)', secondary: '#ffffff' } }),
  error: (message) => toast.error(message, { style: STYLE, duration: 6000 }),
};
