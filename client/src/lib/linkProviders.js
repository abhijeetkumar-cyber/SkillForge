/**
 * Helpers for links to other websites: the name of the website, and the
 * video id of a YouTube link (used for the thumbnail image).
 */

// The websites we know by name. Each entry lists the host names that belong
// to one website, and the friendly name to show for it.
const PROVIDERS = [
  // YouTube has three host names: the main site, the short link site and the privacy friendly embed site.
  { hosts: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'], name: 'YouTube' },
  // Online course websites.
  { hosts: ['udemy.com'], name: 'Udemy' },
  { hosts: ['coursera.org'], name: 'Coursera' },
  { hosts: ['freecodecamp.org'], name: 'freeCodeCamp' },
  // Documentation and tutorial websites.
  { hosts: ['developer.mozilla.org'], name: 'MDN Web Docs' },
  { hosts: ['geeksforgeeks.org'], name: 'GeeksforGeeks' },
  { hosts: ['react.dev'], name: 'React' },
  { hosts: ['khanacademy.org'], name: 'Khan Academy' },
  { hosts: ['academy.hubspot.com'], name: 'HubSpot Academy' },
  { hosts: ['learn.microsoft.com'], name: 'Microsoft Learn' },
  // Google's learning site, under its new and its old host name.
  { hosts: ['skills.google', 'cloudskillsboost.google'], name: 'Google Skills' },
  { hosts: ['github.com'], name: 'GitHub' },
  { hosts: ['w3schools.com'], name: 'W3Schools' },
];

/** The host name without "www.", or null when the text is not a valid URL. */
function getHost(url) {
  // new URL() throws an error when the text is not a valid URL, so we wrap it in try/catch.
  try {
    // Take the host name ("www.Udemy.com"), make it lower case, and remove a "www." at the start.
    // The regular expression /^www\./ means "www." at the very start ("^" is the start, "\." is a real dot).
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    // Not a valid URL.
    return null;
  }
}

// True when the host is the domain itself or one of its subdomains.
// "m.youtube.com" matches "youtube.com", but "notyoutube.com" does not,
// because we check for ".youtube.com" with the dot in front.
function hostMatches(host, domain) {
  return host === domain || host.endsWith(`.${domain}`);
}

/** "https://www.udemy.com/course/x" -> "Udemy". Unknown websites give their host name. */
export function getLinkProvider(url) {
  // Get the clean host name of the link.
  const host = getHost(url);
  // Not a valid URL: show a general word instead.
  if (!host) return 'Website';
  // Find the first provider where at least one of its host names matches.
  // "({ hosts })" takes the hosts list straight out of each provider object.
  const provider = PROVIDERS.find(({ hosts }) => hosts.some((domain) => hostMatches(host, domain)));
  // A known website gives its friendly name. Any other website gives its host name.
  return provider ? provider.name : host;
}

/**
 * The 11-character video id of a YouTube link, or null.
 * Accepts youtube.com/watch?v=ID, youtu.be/ID and youtube.com/embed|shorts|live/ID.
 */
export function getYouTubeVideoId(url) {
  // Get the clean host name. Stop if the link is not a valid URL.
  const host = getHost(url);
  if (!host) return null;

  // Take the path ("/watch") and the query string values ("?v=ID") out of the URL.
  const { pathname, searchParams } = new URL(url);
  // Will hold the id once we find it.
  let videoId = null;

  // Short links look like youtu.be/ID.
  if (host === 'youtu.be') {
    // Drop the first "/" and keep the text up to the next "/".
    videoId = pathname.slice(1).split('/')[0];
  // Full YouTube links, on the normal or the privacy friendly host.
  } else if (hostMatches(host, 'youtube.com') || hostMatches(host, 'youtube-nocookie.com')) {
    // For /watch links, the id is the "v" value in the query string.
    // For /embed/ID, /shorts/ID and /live/ID links, a regular expression takes the part after the second "/".
    // "?.[1]" reads the captured part, or gives undefined when the path does not match.
    videoId = pathname === '/watch' ? searchParams.get('v') : pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1];
  }

  // A real YouTube id is exactly 11 letters, digits, "_" or "-". Return it only if it looks right.
  return videoId && /^[\w-]{11}$/.test(videoId) ? videoId : null;
}

/**
 * The same link written one way, so the API can find duplicates:
 * lower-case host, no "www.", no "#part", no "/" at the end.
 */
export function normalizeLink(url) {
  try {
    // Turn the text into a URL object, so we can change its parts.
    const parsed = new URL(url);
    // Remove the "#part", which only jumps to a place on the page.
    parsed.hash = '';
    // The host in lower case, without "www.".
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    // The path without any "/" at the end. /\/+$/ means "one or more slashes at the end".
    const path = parsed.pathname.replace(/\/+$/, '');
    // Join them back together, keeping the query string ("?id=5") because it can matter.
    // The "https://" part is left out on purpose, so http and https links count as the same.
    return `${host}${path}${parsed.search}`;
  } catch {
    // Not a valid URL: give the text back unchanged.
    return url;
  }
}
