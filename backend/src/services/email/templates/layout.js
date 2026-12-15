/**
 * The shared frame and helpers of every email.
 *
 * Email HTML is old-fashioned on purpose: tables and inline styles, because
 * many mail apps ignore <style> blocks and modern CSS. Colours: the forest
 * green and ivory of the SkillForge workspace.
 */

const { env } = require('../../../config/env');

/** Makes text safe inside HTML: & < > " ' become entities. */
function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** A date like "19 December 2026, 14:30" in the company's time zone (APP_TIMEZONE). */
function formatDate(date) {
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: env.APP_TIMEZONE }).format(new Date(date));
}

/** A calendar day like "20 December 2026" in the company's time zone (due dates: the end of that day). */
function formatDay(date) {
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: env.APP_TIMEZONE }).format(new Date(date));
}

/** A big link that looks like a button. */
function button(href, label) {
  return `<p style="margin:24px 0"><a href="${escapeHtml(href)}" style="background:#1f5f46;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;display:inline-block;font-weight:600">${escapeHtml(label)}</a></p>`;
}

/** The page around the body: the SkillForge name, the body, a short footer. */
function layout({ title, body }) {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#f7f4ec;font-family:Arial,Helvetica,sans-serif;color:#1c2b24">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f4ec;padding:24px 0">
    <tr><td align="center">
      <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:12px;border:1px solid #e3ddcf">
        <tr><td style="background:#0f2e22;color:#f7f4ec;padding:16px 24px;border-radius:12px 12px 0 0;font-size:18px;font-weight:700">SkillForge</td></tr>
        <tr><td style="padding:24px;font-size:15px;line-height:1.6">${body}</td></tr>
        <tr><td style="padding:16px 24px;color:#5b6b63;font-size:12px;border-top:1px solid #e3ddcf">SkillForge company training. This email was sent automatically; replies are not read.</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

module.exports = { layout, escapeHtml, button, formatDate, formatDay };
