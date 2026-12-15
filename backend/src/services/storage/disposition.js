/**
 * The Content-Disposition header of a download: "inline" opens the file in the
 * browser (PDF viewer, video player), "attachment" saves it. The file name is
 * given twice: a plain ASCII copy for old browsers, and the exact UTF-8 name.
 */
function contentDisposition(fileName, download) {
  const ascii = String(fileName).replace(/[^\x20-\x7e]|["\\]/g, '_');
  return `${download ? 'attachment' : 'inline'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

module.exports = { contentDisposition };
