// The toast library the app already uses.
import toast from 'react-hot-toast';

// The plain look of a staff toast in the workspace colours (the global look is the cartoon one).
// The toasts show outside the staff page, so they take the colours here, not from staff-ui.
const STYLE = {
  background: '#ffffff',
  color: '#173d32',
  border: '1px solid #e6e5dc',
  boxShadow: '0 4px 12px rgb(16 44 37 / 0.08)',
  borderRadius: '0.5rem',
  fontFamily: 'var(--font-sans)',
};

/** Short success and error messages in the staff look. */
export const staffToast = {
  success: (message) => toast.success(message, { style: STYLE, iconTheme: { primary: '#286b50', secondary: '#ffffff' } }),
  error: (message) => toast.error(message, { style: STYLE, duration: 6000 }),
};
