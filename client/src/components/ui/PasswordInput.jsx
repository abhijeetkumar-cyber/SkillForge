// useId makes a unique id. useState remembers if the password is shown.
import { useId, useState } from 'react';
// An open eye and a crossed out eye icon.
import { Eye, EyeOff } from 'lucide-react';
// The normal text input, which we reuse here.
import Input from '@/components/ui/Input';

/**
 * An Input for passwords with a show/hide button.
 * Takes the same props as Input, so {...register('password')} works.
 */
export default function PasswordInput({ id: idProp, ...props }) {
  // A unique id, in case the parent did not pass one.
  const generatedId = useId();
  // Use the parent's id if there is one. We need the id here for aria-controls below.
  const id = idProp ?? generatedId;
  // false means the password is hidden as dots. It starts hidden.
  const [isVisible, setIsVisible] = useState(false);

  // The show/hide button, stored in a variable so we can pass it to Input.
  // type="button" stops it from submitting the form.
  // onClick flips isVisible. Using the function argument gives us the latest value.
  // aria-label gives the icon-only button a name for screen readers.
  // aria-pressed makes it a toggle button: screen readers say "pressed" or "not pressed".
  // aria-controls says which input this button changes.
  // focus-ring is our class from index.css that shows a brand outline on keyboard focus.
  const toggleButton = (
    <button
      type="button"
      onClick={() => setIsVisible((visible) => !visible)}
      aria-label="Show password"
      aria-pressed={isVisible}
      aria-controls={id}
      className="focus-ring grid size-9 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700"
    >
      {/* Show the crossed out eye when the password is shown, the open eye when it is hidden. */}
      {isVisible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
    </button>
  );

  // Render a normal Input. Its type switches between "text" (readable) and "password" (dots).
  // The button goes in the right edge, and all other props are passed straight through.
  return <Input id={id} type={isVisible ? 'text' : 'password'} endAdornment={toggleButton} {...props} />;
}
