// One import line for the whole UI kit:
//   import { Button, Card, Input } from '@/components/ui';
// This kind of file is often called a "barrel": it only re-exports things from other files.
// "export { default as Alert } from ..." takes the default export of that file
// and makes it available here under the name Alert.

// A coloured message box (info, success, warning, error).
export { default as Alert } from '@/components/ui/Alert';
// A round user picture, or initials when there is no picture.
export { default as Avatar } from '@/components/ui/Avatar';
// A small coloured status label.
export { default as Badge } from '@/components/ui/Badge';
// The app's button.
export { default as Button } from '@/components/ui/Button';
// A named export (not default): the function that builds button classes, for links that look like buttons.
export { buttonClasses } from '@/components/ui/buttonClasses';
// A white box for grouped content.
export { default as Card } from '@/components/ui/Card';
// A checkbox with a label.
export { default as Checkbox } from '@/components/ui/Checkbox';
// The message a list shows when it is empty.
export { default as EmptyState } from '@/components/ui/EmptyState';
// The label, hint and error frame around a form control.
export { default as FilePicker } from '@/components/ui/FilePicker';
export { default as FormField } from '@/components/ui/FormField';
// A labelled text input.
export { default as Input } from '@/components/ui/Input';
// A dialog window on top of the page.
export { default as Modal } from '@/components/ui/Modal';
// A password input with a show/hide button.
export { default as PasswordInput } from '@/components/ui/PasswordInput';
// A horizontal progress bar.
export { default as ProgressBar } from '@/components/ui/ProgressBar';
// One radio option drawn as a card.
export { default as RadioCard } from '@/components/ui/RadioCard';
// A labelled dropdown list.
export { default as Select } from '@/components/ui/Select';
// A spinning loading icon.
export { default as Spinner } from '@/components/ui/Spinner';
// A row of tabs that switch the content below them.
export { default as Tabs } from '@/components/ui/Tabs';
// A labelled multi-line text input.
export { default as Textarea } from '@/components/ui/Textarea';
