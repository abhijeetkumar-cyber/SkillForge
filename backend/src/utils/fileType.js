/**
 * The real type of a file from its first bytes ("magic numbers"), whatever its
 * name or the browser says (security fix S10 of the plan). A renamed program
 * (virus.exe → notes.pdf) does not start with "%PDF-", so it is refused.
 */

/** The family of the first bytes: pdf, png, jpeg, webp, mp4 (MP4 and MOV), webm, zip, ole, or null. */
function detectType(bytes) {
  const b = Buffer.from(bytes ?? []);
  const ascii = (start, end) => b.subarray(start, end).toString('latin1');
  if (ascii(0, 5) === '%PDF-') return 'pdf';
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  // MP4 and QuickTime (.mov) files start with a box: 4 bytes of length, then its name.
  if (['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(ascii(4, 8))) return 'mp4';
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'webm';
  // PPTX, ODP and Keynote files are ZIP archives; old PPT files are "OLE" compound files.
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return 'zip';
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) return 'ole';
  return null;
}

// What the first bytes must be for each file ending.
const EXPECTED_BY_EXTENSION = {
  '.pdf': ['pdf'],
  '.png': ['png'],
  '.jpg': ['jpeg'],
  '.jpeg': ['jpeg'],
  '.webp': ['webp'],
  '.mp4': ['mp4'],
  '.mov': ['mp4'],
  '.webm': ['webm'],
  '.pptx': ['zip'],
  '.odp': ['zip'],
  '.key': ['zip'],
  '.ppt': ['ole'],
};

/**
 * true when the first bytes fit the file ending. Endings with no rule (the "file"
 * kind: spreadsheets, ZIPs of starter code ...) accept any content, as the mock does.
 */
function contentMatches(extension, bytes) {
  const expected = EXPECTED_BY_EXTENSION[extension];
  return !expected || expected.includes(detectType(bytes));
}

/** The ending of a file name in lower case, like ".pdf" (empty when there is none). */
function extensionOf(name) {
  const dot = String(name).lastIndexOf('.');
  return dot === -1 ? '' : String(name).slice(dot).toLowerCase();
}

// The MIME type of an ending, for a file whose browser type is empty.
const MIME_BY_EXTENSION = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.key': 'application/vnd.apple.keynote',
  '.odp': 'application/vnd.oasis.opendocument.presentation',
};

module.exports = { detectType, contentMatches, extensionOf, MIME_BY_EXTENSION };
