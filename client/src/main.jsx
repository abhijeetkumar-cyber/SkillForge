// main.jsx is the entry point. Vite loads this file first (see index.html),
// and it puts the whole React app on the page.

// StrictMode is a helper component that warns about common mistakes while you develop.
import { StrictMode } from 'react';
// createRoot connects React to a real HTML element in the page.
import { createRoot } from 'react-dom/client';
// RouterProvider shows the right page for the current URL.
import { RouterProvider } from 'react-router/dom';
// QueryClientProvider shares one TanStack Query data cache with every component.
import { QueryClientProvider } from '@tanstack/react-query';
// Toaster is the place on screen where small pop-up messages ("toasts") appear.
import { Toaster } from 'react-hot-toast';
// AuthProvider keeps track of who is logged in and shares it with the app.
import AuthProvider from '@/components/auth/AuthProvider';
// The 3D forest behind the learner pages, and the provider that says which place of the forest is on screen.
import WorldBackdrop from '@/components/world/WorldBackdrop';
import WorldProvider from '@/components/world/WorldProvider';
// The one shared data cache object for TanStack Query.
import { queryClient } from '@/lib/queryClient';
// The list of all URLs and the page each one shows.
import { router } from '@/routes/router';
// The global CSS file (Tailwind and our own styles). Importing it applies it to the page.
// The editorial serif of every heading (Fraunces, with its optical sizes) and the text font (Inter),
// both self-hosted: no request to Google. A font file downloads only when a page uses it.
import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/inter';
import '@/index.css';

// Find the <div id="root"> in index.html, make it a React root,
// and render (draw) our component tree inside it.
createRoot(document.getElementById('root')).render(
  // StrictMode runs extra checks in development only. It has no effect in production.
  <StrictMode>
    {/* The data cache is outside AuthProvider, so logging out can clear it. */}
    {/* client={queryClient} hands our shared cache to every component below. */}
    <QueryClientProvider client={queryClient}>
      {/* Every component inside AuthProvider can ask "who is logged in?" with useAuth(). */}
      <AuthProvider>
        {/* RouterProvider reads the URL and renders the matching page from our router. */}
        {/* WorldProvider sits above the router, so the world stays alive while pages change */}
        {/* and the camera can fly from island to island. */}
        <WorldProvider>
          <WorldBackdrop />
          <RouterProvider router={router} />
        </WorldProvider>
      </AuthProvider>
    </QueryClientProvider>
    {/* Toaster shows toast messages at the top center of the screen. */}
    {/* toastOptions sets the default look and time (4000 ms = 4 seconds) for every toast. */}
    <Toaster
      position="top-center"
      toastOptions={{
        // Tailwind classes added to every toast: small, medium-weight text.
        className: 'text-sm font-medium',
        // How long a toast stays on screen, in milliseconds.
        duration: 4000,
        // The landing look: warm white, a thin warm border, a soft shadow and deep forest text.
        // The colours are tokens (index.css), so a toast has the app's palette.
        style: { background: 'var(--color-paper)', color: 'var(--color-ink)', border: '1px solid var(--color-line)', boxShadow: `0 18px 40px -24px color-mix(in oklab, var(--color-forest-950) 55%, transparent)`, borderRadius: '1rem' },
        // The success icon: emerald with a white tick.
        success: { iconTheme: { primary: 'var(--color-forest-700)', secondary: '#ffffff' } },
      }}
    />
  </StrictMode>,
);
