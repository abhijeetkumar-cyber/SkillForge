/**
 * clientSite: serves the built React app (client/dist) from this server (ADR-013).
 *
 * With SERVE_CLIENT=true one Render service gives the website AND the API on one address, so no
 * Cloudflare Pages site and no proxy are needed. The browser still talks to one origin only: the
 * session cookie stays a first-party cookie, and CORS stays off.
 *
 *   /api/...          not handled here: goes on to the API
 *   /assets/app-1.js  a file of the build: sent as it is
 *   /login            no such file: index.html, and React Router shows the page
 *   /assets/old.js    a missing file: 404 (never index.html, which would break as a script)
 *
 * The security headers of the pages come from client/public/_headers (the build copies it to dist),
 * the same file that Cloudflare Pages reads. So there is one Content-Security-Policy for both hosts.
 */

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');

// client/dist, next to backend/ in the repository.
const CLIENT_DIST = path.join(__dirname, '..', '..', '..', 'client', 'dist');

/** Reads a _headers file: [{ path: '/*', headers: { 'X-Frame-Options': 'DENY', ... } }, ...]. */
function parseHeadersFile(text) {
  const rules = [];
  for (const line of text.split(/\r?\n/)) {
    // Skip empty lines and comments.
    if (!line.trim() || line.trim().startsWith('#')) continue;
    // A line without a space in front is a path; the lines below it, with a space, are its headers.
    if (!/^\s/.test(line)) {
      rules.push({ path: line.trim(), headers: {} });
    } else {
      const colon = line.indexOf(':');
      rules.at(-1).headers[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
    }
  }
  return rules;
}

/** true when a rule path ('/*' or '/assets/*' or an exact path) fits the address. */
const fits = (rulePath, address) => (rulePath.endsWith('*') ? address.startsWith(rulePath.slice(0, -1)) : rulePath === address);

/**
 * Makes the middleware. Throws when the build or its header rules are missing, so a wrong build
 * command stops the deploy with a clear message instead of giving a site without pages.
 */
function clientSite({ dist = CLIENT_DIST } = {}) {
  const index = path.join(dist, 'index.html');
  const headersFile = path.join(dist, '_headers');
  for (const file of [index, headersFile]) {
    if (!fs.existsSync(file)) {
      throw new Error(`SERVE_CLIENT=true, but client/dist/${path.basename(file)} does not exist. Build the website first (npm run build in client/). On Render, leave Root Directory empty.`);
    }
  }
  const rules = parseHeadersFile(fs.readFileSync(headersFile, 'utf8'));

  // index: false: "/" goes through the same index.html code below. Hidden files are never sent.
  const files = express.static(dist, { index: false, redirect: false, dotfiles: 'ignore', cacheControl: false });

  return function serveClient(req, res, next) {
    // The API, and everything that is not reading a page, goes on.
    if (req.path === '/api' || req.path.startsWith('/api/') || !['GET', 'HEAD'].includes(req.method)) return next();

    // "no-cache": the browser keeps a copy but asks each time if it is still the newest. Hashed files get a year from the rules.
    res.set('Cache-Control', 'no-cache');
    for (const rule of rules) if (fits(rule.path, req.path)) res.set(rule.headers);

    // The header rules are settings, not a page. notFound answers with 404.
    const missing = () => {
      res.set('Cache-Control', 'no-store');
      next();
    };
    if (req.path === '/_headers') return missing();

    return files(req, res, (error) => {
      if (error) return next(error);
      // A missing or hidden file (a dot in the last part, or in /assets/) is a real 404. No page address has a dot.
      if (req.path.startsWith('/assets/') || /\.[^/]*$/.test(req.path)) return missing();
      // Every other address is a page of the React app.
      return res.sendFile(index, { cacheControl: false }, (sendError) => sendError && !res.headersSent && next(sendError));
    });
  };
}

module.exports = { clientSite, parseHeadersFile };
