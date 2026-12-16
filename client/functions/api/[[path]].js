/**
 * The same-origin API proxy (Phase 10, ADR-011, decision D3: no custom domain).
 *
 * Cloudflare Pages runs this file as a Pages Function for every request to /api/* on the site
 * (https://<project>.pages.dev/api/...). It sends the request on to the Express API on Render and
 * returns the answer unchanged, with its Set-Cookie header. So the browser talks to one origin only:
 * the session cookie is a first-party cookie of pages.dev, and the API needs no CORS.
 *
 * Browser ─▶ https://<project>.pages.dev/api/auth/me ─▶ this function
 *        ─▶ https://<service>.onrender.com/api/auth/me  + header X-Proxy-Secret
 *
 * Two encrypted Pages variables (Settings → Variables and Secrets; never in the client build):
 *   API_ORIGIN    the Render address, for example https://skillforge-api.onrender.com (no slash at the end)
 *   PROXY_SECRET  the same long random text as PROXY_SECRET on Render (32 characters or more)
 * In production the API refuses every request without the right X-Proxy-Secret (proxyGuard), so a
 * direct call to onrender.com gets 403, and the CF-Connecting-IP header is trusted only from here.
 *
 * Nothing in this file is sent to the browser: the variables stay on Cloudflare.
 */

// Request headers that must not go on to Render: the Host of pages.dev, and any proxy secret a caller tries to send.
// x-sf-client-ip: only this function may set it (the browser's own value is removed first).
const DROPPED_REQUEST_HEADERS = ['host', 'x-proxy-secret', 'x-sf-client-ip'];

/** An error answer in the API's own shape, so the app shows the message like any API error. */
function errorResponse(status, code, message) {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/**
 * Runs for every method (GET, POST, PUT, PATCH, DELETE ...) on /api and everything under it.
 * context.request: the browser's request. context.env: the Pages variables.
 */
export async function onRequest(context) {
  const { request, env } = context;

  // A missing variable is a setup mistake: say so plainly, without naming any value.
  if (!env.API_ORIGIN || !env.PROXY_SECRET) {
    return errorResponse(503, 'PROXY_NOT_CONFIGURED', 'SkillForge is not set up yet. Try again later.');
  }

  // The same path and query on the API: /api/courses?status=x → https://<render>/api/courses?status=x
  const incoming = new URL(request.url);
  const target = new URL(`${incoming.pathname}${incoming.search}`, env.API_ORIGIN);

  // Copy the browser's headers (cookie, content type, Origin for the API's write check, CF-Connecting-IP),
  // drop the two above, then add the secret that proves the request came through this proxy.
  const headers = new Headers(request.headers);
  DROPPED_REQUEST_HEADERS.forEach((name) => headers.delete(name));
  headers.set('X-Proxy-Secret', env.PROXY_SECRET);
  // The visitor's IP address, as Cloudflare saw it. Render is also behind Cloudflare, and on that
  // second hop CF-Connecting-IP can become Cloudflare's own address; the API's rate limits read
  // this header instead (security audit 2026-12-15, finding M-2).
  const clientIp = request.headers.get('cf-connecting-ip');
  if (clientIp) headers.set('X-SF-Client-IP', clientIp);

  // GET and HEAD have no body. Other bodies are read whole: API bodies are small JSON (the API refuses more
  // than 100 KB), and file bytes never pass here (they go straight to B2 with a signed link).
  const hasBody = !['GET', 'HEAD'].includes(request.method);
  const body = hasBody ? await request.arrayBuffer() : undefined;

  try {
    // redirect 'manual': give a redirect back to the browser as it is, never follow it here.
    return await fetch(target, {
      method: request.method,
      headers,
      body,
      redirect: 'manual',
    });
  } catch {
    // Render did not answer (asleep on the free plan and still starting, or down).
    return errorResponse(502, 'API_UNREACHABLE', 'SkillForge cannot reach the server. Try again in a minute.');
  }
}
