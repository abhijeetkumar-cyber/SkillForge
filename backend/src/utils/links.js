/**
 * Helpers for links to other websites (the backend copy of client/src/lib/linkProviders.js).
 */

const PROVIDERS = [
  { hosts: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'], name: 'YouTube' },
  { hosts: ['udemy.com'], name: 'Udemy' },
  { hosts: ['coursera.org'], name: 'Coursera' },
  { hosts: ['freecodecamp.org'], name: 'freeCodeCamp' },
  { hosts: ['developer.mozilla.org'], name: 'MDN Web Docs' },
  { hosts: ['geeksforgeeks.org'], name: 'GeeksforGeeks' },
  { hosts: ['react.dev'], name: 'React' },
  { hosts: ['khanacademy.org'], name: 'Khan Academy' },
  { hosts: ['academy.hubspot.com'], name: 'HubSpot Academy' },
  { hosts: ['learn.microsoft.com'], name: 'Microsoft Learn' },
  { hosts: ['skills.google', 'cloudskillsboost.google'], name: 'Google Skills' },
  { hosts: ['github.com'], name: 'GitHub' },
  { hosts: ['w3schools.com'], name: 'W3Schools' },
];

/** The host name without "www.", or null when the text is not a valid URL. */
function getHost(url) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

const hostMatches = (host, domain) => host === domain || host.endsWith(`.${domain}`);

/** "https://www.udemy.com/course/x" → "Udemy". Unknown websites give their host name. */
function getLinkProvider(url) {
  const host = getHost(url);
  if (!host) return 'Website';
  const provider = PROVIDERS.find(({ hosts }) => hosts.some((domain) => hostMatches(host, domain)));
  return provider ? provider.name : host;
}

/** The same link written one way, to find duplicates: lower-case host, no "www.", no "#part", no "/" at the end. */
function normalizeLink(url) {
  try {
    const parsed = new URL(url);
    parsed.hash = '';
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const path = parsed.pathname.replace(/\/+$/, '');
    return `${host}${path}${parsed.search}`;
  } catch {
    return url;
  }
}

module.exports = { getLinkProvider, normalizeLink };
