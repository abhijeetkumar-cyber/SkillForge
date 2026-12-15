import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    // Development only: the browser calls http://localhost:5173/api/..., and
    // Vite passes those requests on to the Express API on port 4000.
    // The browser then talks to ONE origin, so the API's httpOnly session
    // cookie is a normal first-party cookie and no CORS is needed. In
    // production the Cloudflare Pages Function does the same job (ADR-011).
    // API_PROXY_TARGET (optional, read on your computer only, never sent to the browser) points the proxy
    // at another API address, for example a second test server: API_PROXY_TARGET=http://localhost:4100 npm run dev
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'http://localhost:4000',
      },
    },
  },
});
