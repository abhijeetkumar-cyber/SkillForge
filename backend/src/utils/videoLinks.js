/**
 * Video links in lessons: which site a link is from, and the address of its player.
 * The backend copy of client/src/lib/videoLinks.js (the lesson page and the API must agree):
 * YouTube and Vimeo links play inside the lesson (privacy-friendly players); any other
 * link opens in a new tab.
 */

const YOUTUBE_ID = /^[\w-]{11}$/;
const VIMEO_ID = /^\d+$/;

/** The YouTube video id of a link, or null. Takes watch?v=, youtu.be/, /embed/, /shorts/ and /live/ links. */
function youTubeIdOf(url) {
  const host = url.hostname.replace(/^www\.|^m\./, '');
  if (host === 'youtu.be') return url.pathname.slice(1).split('/')[0];
  if (host !== 'youtube.com' && host !== 'youtube-nocookie.com') return null;
  if (url.pathname === '/watch') return url.searchParams.get('v');
  const [, section, id] = url.pathname.split('/');
  return ['embed', 'shorts', 'live'].includes(section) ? id : null;
}

/** The Vimeo video id of a link, or null. Takes vimeo.com/<id> and player.vimeo.com/video/<id>. */
function vimeoIdOf(url) {
  const host = url.hostname.replace(/^www\./, '');
  if (host === 'player.vimeo.com') return url.pathname.split('/')[2] ?? null;
  if (host !== 'vimeo.com') return null;
  return url.pathname.split('/').find((part) => VIMEO_ID.test(part)) ?? null;
}

/**
 * What to do with a video link:
 *   { provider: 'youtube' | 'vimeo', embedUrl, url }  play it inside the page
 *   { provider: 'other', embedUrl: null, url }        show an "Open video" button
 *   null                                              no link, or not a valid http(s) link
 */
function parseVideoLink(text) {
  if (!text) return null;
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const youTubeId = youTubeIdOf(url);
  if (youTubeId && YOUTUBE_ID.test(youTubeId)) return { provider: 'youtube', embedUrl: `https://www.youtube-nocookie.com/embed/${youTubeId}?rel=0`, url: url.href };
  const vimeoId = vimeoIdOf(url);
  if (vimeoId && VIMEO_ID.test(vimeoId)) return { provider: 'vimeo', embedUrl: `https://player.vimeo.com/video/${vimeoId}?dnt=1`, url: url.href };
  return { provider: 'other', embedUrl: null, url: url.href };
}

module.exports = { parseVideoLink };
