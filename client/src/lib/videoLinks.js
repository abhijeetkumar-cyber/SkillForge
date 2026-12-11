/**
 * Video links in lessons: which site a link is from, and the address of its player.
 * YouTube and Vimeo links play inside the lesson (an iframe). Any other link opens in a new tab.
 * The service uses this too, so the page and the "server" agree on what a link is.
 */

// The 11-character YouTube video id: letters, digits, "-" and "_".
const YOUTUBE_ID = /^[\w-]{11}$/;
// A Vimeo video id: digits only.
const VIMEO_ID = /^\d+$/;

/** The YouTube video id of a link, or null. Takes watch?v=, youtu.be/, /embed/, /shorts/ and /live/ links. */
function youTubeIdOf(url) {
  const host = url.hostname.replace(/^www\.|^m\./, '');
  // A short link: the id is the path, like youtu.be/abc123def45.
  if (host === 'youtu.be') return url.pathname.slice(1).split('/')[0];
  if (host !== 'youtube.com' && host !== 'youtube-nocookie.com') return null;
  // The normal page: the id is the "v" parameter.
  if (url.pathname === '/watch') return url.searchParams.get('v');
  // /embed/<id>, /shorts/<id> and /live/<id>.
  const [, section, id] = url.pathname.split('/');
  return ['embed', 'shorts', 'live'].includes(section) ? id : null;
}

/** The Vimeo video id of a link, or null. Takes vimeo.com/<id> and player.vimeo.com/video/<id>. */
function vimeoIdOf(url) {
  const host = url.hostname.replace(/^www\./, '');
  if (host === 'player.vimeo.com') return url.pathname.split('/')[2] ?? null;
  if (host !== 'vimeo.com') return null;
  // The first part of the path that is all digits (vimeo.com/channels/x/123 has it later).
  return url.pathname.split('/').find((part) => VIMEO_ID.test(part)) ?? null;
}

/**
 * What to do with a video link:
 *   { provider: 'youtube' | 'vimeo', embedUrl, url }  play it inside the page (privacy-friendly players)
 *   { provider: 'other', embedUrl: null, url }        show an "Open video" button
 *   null                                              no link, or not a valid http(s) link
 */
export function parseVideoLink(text) {
  // No link at all.
  if (!text) return null;
  // new URL() throws for text that is not a link.
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  // Only web links (never javascript: or data: links).
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const youTubeId = youTubeIdOf(url);
  // youtube-nocookie.com: YouTube's player that sets no cookies until the video plays.
  if (youTubeId && YOUTUBE_ID.test(youTubeId)) return { provider: 'youtube', embedUrl: `https://www.youtube-nocookie.com/embed/${youTubeId}?rel=0`, url: url.href };
  const vimeoId = vimeoIdOf(url);
  // dnt=1 asks Vimeo not to track the viewer.
  if (vimeoId && VIMEO_ID.test(vimeoId)) return { provider: 'vimeo', embedUrl: `https://player.vimeo.com/video/${vimeoId}?dnt=1`, url: url.href };
  return { provider: 'other', embedUrl: null, url: url.href };
}
