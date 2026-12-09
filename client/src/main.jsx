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
// The 3D cartoon world behind every page, and the provider that says which island is on screen.
import WorldBackdrop from '@/components/world/WorldBackdrop';
import WorldProvider from '@/components/world/WorldProvider';
// The one shared data cache object for TanStack Query.
import { queryClient } from '@/lib/queryClient';
// The list of all URLs and the page each one shows.
import { router } from '@/routes/router';
// The global CSS file (Tailwind and our own styles). Importing it applies it to the page.
// The rounded cartoon heading font (Fredoka, self-hosted: no request to Google).
import '@fontsource-variable/fredoka';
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
        // Brand colour (brand-600) for the success icon.
        // primary is the icon circle colour, secondary is the tick colour.
        // The cartoon look: paper, an ink outline and a solid base, in the rounded font.
        style: { background: '#fffaf0', color: '#261e48', border: '2px solid #261e48', boxShadow: '0 3px 0 0 #261e48', borderRadius: '1rem', fontFamily: 'var(--font-display)' },
        success: { iconTheme: { primary: '#3f8f34', secondary: '#ffffff' } },
      }}
    />
  </StrictMode>,
);
