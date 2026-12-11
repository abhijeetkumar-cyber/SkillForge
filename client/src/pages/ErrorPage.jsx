// isRouteErrorResponse checks if an error is an HTTP-style response (status + text).
// Link changes the URL without a full page reload.
// useRouteError gives the error that a route threw.
import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
// Icons from lucide-react: a reload arrow and a house.
import { House, RotateCcw } from 'lucide-react';
// The SkillForge logo (a link to the home page), so the page still has a way home.
import Logo from '@/components/layout/Logo';
// The page title over the forest.
import GroveHeader from '@/components/grove/GroveHeader';
// The UI kit button.
import { Button } from '@/components/ui';
// Glides the 3D forest camera to this page's place (the far end of the path).
import useWorldStation from '@/hooks/useWorldStation';

// Turns any kind of error into a title and a message that a person can read.
function getErrorDetails(error) {
  // Case 1: the router made a response error (for example 404 Not Found).
  if (isRouteErrorResponse(error)) {
    return {
      // For example "404 Not Found".
      title: `${error.status} ${error.statusText}`,
      // Use error.data if it is text; else use a general message.
      message: typeof error.data === 'string' ? error.data : 'The page could not be loaded.',
    };
  }
  // Case 2: a normal JavaScript Error (for example a bug in a component).
  if (error instanceof Error) {
    return { title: 'Something went wrong', message: error.message };
  }
  // Case 3: something else was thrown (a string or an object). Show a general message.
  return { title: 'Something went wrong', message: 'An unexpected error occurred.' };
}

// Rendered by the router instead of the layout when a route throws,
// so it must not depend on the Navbar or Footer.
// It is still inside WorldProvider (main.jsx), so the 3D world stays behind it.
export default function ErrorPage() {
  // Move the forest camera to the far end of the path (the "lost" place).
  useWorldStation('lost');
  // The error that the route threw.
  const error = useRouteError();
  // Get the text to show. The { title, message } syntax takes two fields from the returned object.
  const { title, message } = getErrorDetails(error);

  // In development only, write the full error to the browser console to help you debug.
  if (import.meta.env.DEV) {
    console.error(error);
  }

  // A full-screen frame with no background, so the 3D forest shows through.
  // The logo sits at the top; the title is in the center.
  return (
    <div className="flex min-h-dvh flex-col px-4 py-6 sm:px-8">
      {/* React 19 moves a <title> element into the page <head>: this is the browser tab text. */}
      <title>Something went wrong | SkillForge</title>

      {/* The logo in ivory on the forest. */}
      <header>
        <Logo onDark />
      </header>

      {/* The middle area grows (flex-1) and centers the title. */}
      <main id="main-content" className="grid flex-1 place-items-center py-12">
        {/* role="alert" makes screen readers read the error at once. */}
        {/* enter: a one-time fade and rise (a fade only with less motion). */}
        <div className="enter w-full max-w-2xl" role="alert">
          {/* The title over the forest: the error title (h1), the message and the two actions. */}
          {/* break-words lets a long error message wrap instead of overflowing. */}
          <GroveHeader
            eyebrow="Something went wrong"
            title={title}
            description={<span className="break-words">{message}</span>}
            actions={
              <>
                {/* "Try again" reloads the whole browser page. Button is type="button" by default. */}
                <Button variant="game" leftIcon={RotateCcw} onClick={() => window.location.reload()}>
                  Try again
                </Button>
                {/* A link back to the home page, a hairline button on the forest. */}
                <Link to="/" className="lux-btn-ghost min-h-11 px-5 text-sm">
                  {/* The icon is only decoration, so screen readers skip it. */}
                  <House className="size-4" aria-hidden="true" />
                  Go to home page
                </Link>
              </>
            }
          />
        </div>
      </main>
    </div>
  );
}
