/** The error of a whole form (not one field), from the service. Nothing when there is no message. */
export default function FormError({ message }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
      {message}
    </p>
  );
}
