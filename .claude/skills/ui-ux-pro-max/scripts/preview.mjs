#!/usr/bin/env node
// Self-contained HTML preview of a generated design system.
//
// Writes preview.html with inline CSS (no JS framework, no Tailwind CDN).
// Google Fonts are linked when the pairing provides a URL; system-font
// fallbacks keep the page readable offline.
//
// JavaScript port of preview.py (same names, same control flow, same output).

import { randomInt } from 'node:crypto';
import { closeSync, fsyncSync, mkdirSync, openSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve as resolvePath } from 'node:path';

import {
  SEMANTIC_COLOR_ENTRIES,
  _button_outline_text_color,
  _contrast_ratio,
  _palette_is_dark,
  _write_persisted_file,
  resolve_preview_locale,
  safe_slug,
} from './design-system.mjs';
import {
  PyValueError, pyFixed, pyHtmlEscape, pyPath, pyPathParent, pyRe, pyStr, pyStrip, pyTruthy,
} from './py-compat.mjs';

// Re-exported like the names preview.py imports into its own namespace.
export {
  SEMANTIC_COLOR_ENTRIES, _button_outline_text_color, _contrast_ratio, _palette_is_dark,
  _write_persisted_file, resolve_preview_locale, safe_slug,
};

// ============ PYTHON SEMANTICS HELPERS (not part of preview.py) ============

// a or b with Python truthiness.
const _or = (a, b) => (pyTruthy(a) ? a : b);

// dict.get(key, default) on a plain object; a non-dict raises like Python's AttributeError.
const _get = (obj, key, dflt = null) => {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new TypeError(`'${obj === null || obj === undefined ? 'NoneType' : typeof obj}' object has no attribute 'get'`);
  }
  return Object.hasOwn(obj, key) ? obj[key] : dflt;
};

// A str where Python calls a str method (strip, split, startswith) on the value.
const _str = (value) => {
  if (typeof value !== 'string') throw new TypeError(`'${typeof value}' object has no attribute 'strip'`);
  return value;
};

// ============ PREVIEW ============

export const _SAFE_HEX = pyRe('^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$');
export const _GOOGLE_FONTS_PREFIXES = [
  'https://fonts.googleapis.com/',
  'https://fonts.gstatic.com/',
];

// Surface / on-surface pairs used for WCAG contrast badges.
export const _CONTRAST_PAIRS = [
  ['primary', 'on_primary'],
  ['secondary', 'on_secondary'],
  ['accent', 'on_accent'],
  ['background', 'foreground'],
  ['card', 'card_foreground'],
  ['muted', 'muted_foreground'],
  ['destructive', 'on_destructive'],
];

export const _ON_ROLE = Object.fromEntries(_CONTRAST_PAIRS.map(([surface, on]) => [surface, on]));
Object.assign(_ON_ROLE, Object.fromEntries(_CONTRAST_PAIRS.map(([surface, on]) => [on, surface])));

export function _text(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return pyHtmlEscape(pyStr(value), false);
}

export function _attr(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return pyHtmlEscape(pyStr(value), true);
}

export function _css_color(value, fallback = null) {
  const raw = pyStrip(_str(_or(value, '')));
  if (_SAFE_HEX.match(raw)) {
    return raw;
  }
  if (pyTruthy(fallback) && _SAFE_HEX.match(pyStrip(_str(fallback)))) {
    return pyStrip(fallback);
  }
  return '';
}

export function _css_font(name) {
  // Font family names are letters, digits, spaces and hyphens. Anything else
  // (quotes, backslashes, `<`, `;`, braces) could break out of the CSS string
  // or close the surrounding <style> block, so drop it.
  const cleaned = pyStrip(pyRe(String.raw`[^\w \-]`).sub('', pyStrip(_str(_or(name, '')))));
  return _or(cleaned, 'sans-serif');
}

export function _google_fonts_href(url) {
  const raw = pyStrip(_str(_or(url, '')));
  if (_GOOGLE_FONTS_PREFIXES.some((prefix) => raw.startsWith(prefix))) {
    return _attr(raw);
  }
  return '';
}

export function _wcag_level(ratio) {
  if (ratio === null || ratio === undefined) {
    return '';
  }
  if (ratio >= 7) {
    return 'AAA';
  }
  if (ratio >= 4.5) {
    return 'AA';
  }
  return 'Fail';
}

export function _format_ratio(ratio) {
  if (ratio === null || ratio === undefined) {
    return '';
  }
  return `${pyFixed(ratio, 2)}:1`;
}

export function _is_dark(design_system) {
  if (_get(design_system, 'color_mode') === 'dark') {
    return true;
  }
  const colors = _or(_get(design_system, 'colors'), {});
  return _palette_is_dark({ Background: _get(colors, 'background', '') });
}

export function _role_contrast(colors, key) {
  const pair_key = Object.hasOwn(_ON_ROLE, key) ? _ON_ROLE[key] : null;
  if (!pair_key) {
    return null;
  }
  return _contrast_ratio(_get(colors, key, ''), _get(colors, pair_key, ''));
}

// Render a dependency-free HTML page for the generated design system.
export function format_preview_html(design_system) {
  const project = _or(_get(design_system, 'project_name'), 'Design system');
  const explicit_ui_direction = _get(design_system, 'ui_direction');
  const explicit_lang = _get(design_system, 'lang');
  const explicit_direction = _get(design_system, 'direction');
  let html_lang;
  let direction;
  if (explicit_ui_direction === 'ltr' || explicit_ui_direction === 'rtl') {
    html_lang = _or(explicit_lang, 'en');
    direction = explicit_ui_direction;
  } else {
    [html_lang, direction] = resolve_preview_locale(
      pyStr(project), explicit_lang, explicit_direction,
    );
  }
  const is_rtl = direction === 'rtl';
  const html_dir = is_rtl ? ' dir="rtl"' : '';
  const eyebrow_spacing = is_rtl ? '0' : '0.08em';
  const eyebrow_transform = is_rtl ? 'none' : 'uppercase';
  const badge_spacing = is_rtl ? '0' : '0.04em';
  const category = _or(_get(design_system, 'category'), '');
  const style = _or(_get(design_system, 'style'), {});
  const colors = _or(_get(design_system, 'colors'), {});
  const typography = _or(_get(design_system, 'typography'), {});
  const effects = _or(_get(design_system, 'key_effects'), '');
  const anti_patterns = _or(_get(design_system, 'anti_patterns'), '');
  const notes = _or(_get(colors, 'notes'), '');
  const heading_font = _or(_get(typography, 'heading'), 'sans-serif');
  const body_font = _or(_get(typography, 'body'), 'sans-serif');
  const google_href = _google_fonts_href(_or(_get(typography, 'google_fonts_url'), ''));
  const dark = _is_dark(design_system);

  const css_vars = [];
  for (const [, key, css_var] of SEMANTIC_COLOR_ENTRIES) {
    const hex_val = _css_color(_get(colors, key, ''));
    if (hex_val) {
      css_vars.push(`    ${css_var}: ${hex_val};`);
    }
  }

  const background = _css_color(_get(colors, 'background'), '#FFFFFF') || '#FFFFFF';
  const foreground = _css_color(_get(colors, 'foreground'), '#111111') || '#111111';
  const card = _css_color(_get(colors, 'card'), background) || background;
  const card_fg = _css_color(_get(colors, 'card_foreground'), foreground) || foreground;
  const primary = _css_color(_get(colors, 'primary'), '#2563EB') || '#2563EB';
  const on_primary = _css_color(_get(colors, 'on_primary')) || _css_color(
    _get(colors, 'foreground'), '#FFFFFF',
  ) || '#FFFFFF';
  const secondary = _css_color(_get(colors, 'secondary'), primary) || primary;
  const on_secondary = _css_color(_get(colors, 'on_secondary')) || on_primary;
  const accent = _css_color(_or(_get(colors, 'accent'), _get(colors, 'cta')), primary) || primary;
  const on_accent = _css_color(_or(_get(colors, 'on_accent'), _get(colors, 'on_cta'))) || on_primary;
  const destructive = _css_color(_get(colors, 'destructive'), '#DC2626') || '#DC2626';
  const on_destructive = _css_color(_get(colors, 'on_destructive')) || '#FFFFFF';
  const muted = _css_color(_get(colors, 'muted'), card) || card;
  const muted_fg = _css_color(_get(colors, 'muted_foreground'), foreground) || foreground;
  const border = _css_color(_get(colors, 'border'), foreground) || foreground;
  const ring = _css_color(_get(colors, 'ring'), primary) || primary;
  const secondary_text = _css_color(_button_outline_text_color(colors), foreground) || foreground;
  void on_secondary; // Computed but unused, as in preview.py.

  const heading_stack = `"${_css_font(heading_font)}", system-ui, -apple-system, "Segoe UI", sans-serif`;
  const body_stack = `"${_css_font(body_font)}", system-ui, -apple-system, "Segoe UI", sans-serif`;

  const swatches = [];
  for (const [label, key, css_var] of SEMANTIC_COLOR_ENTRIES) {
    const hex_val = _css_color(_get(colors, key, ''));
    if (!hex_val) {
      continue;
    }
    const ratio = _role_contrast(colors, key);
    const pair_key = Object.hasOwn(_ON_ROLE, key) ? _ON_ROLE[key] : null;
    const pair_hex = pair_key ? _css_color(_get(colors, pair_key, '')) : '';
    const level = _wcag_level(ratio);
    let ratio_html = '';
    if (ratio !== null && ratio !== undefined) {
      const badge_class = level === 'AAA' ? 'badge-aaa' : level === 'AA' ? 'badge-aa' : 'badge-fail';
      const pair_entry = SEMANTIC_COLOR_ENTRIES.find((entry) => entry[1] === pair_key);
      const pair_label = pair_entry ? pair_entry[0] : pair_key;
      ratio_html = (
        `<p class="swatch-contrast">vs ${_text(pair_label)} `
        + `<code dir="ltr" style="unicode-bidi:isolate">${_text(pair_hex)}</code>: `
        + `<span dir="ltr" style="unicode-bidi:isolate">${_text(_format_ratio(ratio))}</span> `
        + `<span class="badge ${badge_class}" dir="ltr" style="unicode-bidi:isolate">${_text(level)}</span></p>`
      );
    }
    swatches.push(
      '<li class="swatch">'
      + `<div class="swatch-chip" style="background:${hex_val}" aria-hidden="true"></div>`
      + '<div class="swatch-meta">'
      + `<p class="swatch-role">${_text(label)}</p>`
      + `<p><code dir="ltr" style="unicode-bidi:isolate">${_text(hex_val)}</code> `
      + `<code dir="ltr" style="unicode-bidi:isolate">${_text(css_var)}</code></p>`
      + `${ratio_html}`
      + '</div></li>',
    );
  }

  const anti_items = [];
  for (let clause of (pyTruthy(anti_patterns) ? _str(anti_patterns).split('+') : [])) {
    clause = pyStrip(clause);
    if (clause) {
      anti_items.push(`<li>${_text(clause)}</li>`);
    }
  }
  if (!anti_items.length) {
    anti_items.push('<li>None listed for this system.</li>');
  }

  let font_links = '';
  if (google_href) {
    font_links = (
      '  <link rel="preconnect" href="https://fonts.googleapis.com">\n'
      + '  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
      + `  <link rel="stylesheet" href="${google_href}">\n`
    );
  }

  const color_scheme = dark ? 'dark' : 'light';
  const notes_html = (
    pyTruthy(notes) ? `<p class="notes">${_text(notes)}</p>` : ''
  );
  const effects_html = pyTruthy(effects) ? _text(effects) : 'None listed for this system.';
  const css_vars_block = css_vars.join('\n');
  const swatches_html = swatches.join('');
  const anti_html = anti_items.join('');
  const style_name = _get(style, 'name');
  // " · " + category raises TypeError in Python unless category is a str.
  const category_suffix = pyTruthy(category) ? ` · ${_str(category)}` : '';

  return `<!DOCTYPE html>
<html lang="${pyHtmlEscape(html_lang)}"${html_dir}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="${color_scheme}">
  <title>${_attr(project)} design system preview</title>
${font_links}  <style>
    :root {
${css_vars_block}
      --font-heading: ${heading_stack};
      --font-body: ${body_stack};
    }
    *, *::before, *::after { box-sizing: border-box; }
    html { font-size: 16px; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: var(--font-body);
      background: ${background};
      color: ${foreground};
      line-height: 1.5;
    }
    a:focus-visible,
    button:focus-visible,
    input:focus-visible {
      outline: 3px solid ${ring};
      outline-offset: 2px;
    }
    header, main {
      width: min(1100px, calc(100% - 2rem));
      margin-inline: auto;
    }
    header {
      padding: 2.5rem 0 1.5rem;
      border-bottom: 1px solid ${border};
    }
    .eyebrow {
      margin: 0 0 0.35rem;
      text-transform: ${eyebrow_transform};
      letter-spacing: ${eyebrow_spacing};
      font-size: 0.75rem;
      color: ${muted_fg};
    }
    h1, h2, h3, .specimen-heading {
      font-family: var(--font-heading);
      line-height: 1.2;
      margin: 0 0 0.5rem;
    }
    html[dir="rtl"] h1, html[dir="rtl"] h2, html[dir="rtl"] h3, html[dir="rtl"] .specimen-heading {
      letter-spacing: 0;
    }
    [dir="auto"] { unicode-bidi: isolate; }
    h1 { font-size: 2.25rem; }
    h2 { font-size: 1.5rem; }
    h3 { font-size: 1.2rem; }
    main { padding: 2rem 0 4rem; display: grid; gap: 2.5rem; }
    section {
      background: ${card};
      color: ${card_fg};
      border: 1px solid ${border};
      border-radius: 12px;
      padding: 1.5rem;
    }
    .swatches {
      list-style: none;
      margin: 1rem 0 0;
      padding: 0;
      display: grid;
      gap: 0.75rem;
      grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    }
    .swatch {
      display: flex;
      gap: 0.75rem;
      align-items: flex-start;
    }
    .swatch-chip {
      width: 3rem;
      height: 3rem;
      border-radius: 8px;
      border: 1px solid ${border};
      flex-shrink: 0;
    }
    .swatch-meta p { margin: 0; font-size: 0.9rem; }
    .swatch-role { font-weight: 600; }
    .swatch-contrast { color: ${muted_fg}; }
    code { font-size: 0.85em; }
    .badge {
      display: inline-block;
      margin-inline-start: 0.35rem;
      padding: 0.05rem 0.4rem;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: ${badge_spacing};
    }
    .badge-aaa { background: ${primary}; color: ${on_primary}; }
    .badge-aa { background: ${muted}; color: ${muted_fg}; }
    .badge-fail { background: ${destructive}; color: ${on_destructive}; }
    .type-scale { display: grid; gap: 0.75rem; }
    .type-scale p { margin: 0; max-width: 42rem; }
    .btn-row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      margin: 0.75rem 0;
    }
    .btn {
      font-family: var(--font-body);
      font-weight: 600;
      font-size: 1rem;
      padding: 12px 24px;
      border-radius: 8px;
      border: 2px solid transparent;
      cursor: pointer;
      transition: opacity 200ms ease, transform 200ms ease, box-shadow 200ms ease;
    }
    .btn-primary { background: ${primary}; color: ${on_primary}; }
    .btn-secondary {
      background: transparent;
      color: ${secondary_text};
      border-color: ${secondary};
    }
    .btn-accent { background: ${accent}; color: ${on_accent}; }
    .btn-destructive { background: ${destructive}; color: ${on_destructive}; }
    .btn:hover, .btn.is-hover {
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.18);
      transform: translateY(-1px);
    }
    .btn:focus-visible, .btn.is-focus {
      outline: 3px solid ${ring};
      outline-offset: 2px;
    }
    .btn:disabled, .btn.is-disabled {
      opacity: 0.45;
      cursor: not-allowed;
      transform: none;
    }
    .state-label {
      font-size: 0.8rem;
      color: ${muted_fg};
      margin: 0.25rem 0 0;
    }
    .preview-card {
      background: ${card};
      color: ${card_fg};
      border: 1px solid ${border};
      border-radius: 12px;
      padding: 1.5rem;
      box-shadow: 0 4px 6px rgba(0,0,0,0.1);
      max-width: 28rem;
    }
    .field { display: grid; gap: 0.35rem; max-width: 28rem; }
    .field + .field { margin-top: 1rem; }
    label { font-weight: 600; }
    input[type="text"], input[type="email"] {
      font: inherit;
      padding: 12px 16px;
      border: 1px solid ${border};
      border-radius: 8px;
      background: ${background};
      color: ${foreground};
    }
    input[aria-invalid="true"] {
      border-color: ${destructive};
    }
    .help { margin: 0; color: ${muted_fg}; font-size: 0.9rem; }
    .error {
      margin: 0;
      color: ${on_destructive};
      background: ${destructive};
      font-size: 0.9rem;
      font-weight: 600;
      padding: 0.4rem 0.6rem;
      border-radius: 6px;
    }
    .notes { color: ${muted_fg}; }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        scroll-behavior: auto !important;
      }
      .btn:hover, .btn.is-hover { transform: none; }
    }
  </style>
</head>
<body>
  <header>
    <p class="eyebrow">Design system preview</p>
    <h1 dir="auto">${_text(project)}</h1>
    <p>${_text(_or(style_name, 'Unspecified style'))}${_text(category_suffix)}</p>
  </header>
  <main>
    <section aria-labelledby="palette-heading">
      <h2 id="palette-heading">Palette</h2>
      ${notes_html}
      <ul class="swatches">
        ${swatches_html}
      </ul>
    </section>
    <section aria-labelledby="type-heading">
      <h2 id="type-heading">Typography</h2>
      <p class="help">Heading: ${_text(heading_font)} · Body: ${_text(body_font)}</p>
      <div class="type-scale">
        <p class="specimen-heading" style="font-size:2.5rem">Display · ${_text(heading_font)}</p>
        <h3>Heading 2 · ${_text(heading_font)}</h3>
        <p>Body copy in ${_text(body_font)}. The generated pairing is shown at a readable scale so you can judge hierarchy, weight, and line length before building components. Pack my box with five dozen liquor jugs.</p>
      </div>
    </section>
    <section aria-labelledby="buttons-heading">
      <h2 id="buttons-heading">Buttons</h2>
      <p class="state-label">Default</p>
      <div class="btn-row">
        <button class="btn btn-primary" type="button">Primary</button>
        <button class="btn btn-secondary" type="button">Secondary</button>
        <button class="btn btn-accent" type="button">Accent</button>
        <button class="btn btn-destructive" type="button">Destructive</button>
      </div>
      <p class="state-label">Hover</p>
      <div class="btn-row">
        <button class="btn btn-primary is-hover" type="button">Primary</button>
        <button class="btn btn-secondary is-hover" type="button">Secondary</button>
        <button class="btn btn-accent is-hover" type="button">Accent</button>
        <button class="btn btn-destructive is-hover" type="button">Destructive</button>
      </div>
      <p class="state-label">Focus-visible</p>
      <div class="btn-row">
        <button class="btn btn-primary is-focus" type="button">Primary</button>
        <button class="btn btn-secondary is-focus" type="button">Secondary</button>
        <button class="btn btn-accent is-focus" type="button">Accent</button>
        <button class="btn btn-destructive is-focus" type="button">Destructive</button>
      </div>
      <p class="state-label">Disabled</p>
      <div class="btn-row">
        <button class="btn btn-primary" type="button" disabled>Primary</button>
        <button class="btn btn-secondary" type="button" disabled>Secondary</button>
        <button class="btn btn-accent" type="button" disabled>Accent</button>
        <button class="btn btn-destructive" type="button" disabled>Destructive</button>
      </div>
    </section>
    <section aria-labelledby="card-heading">
      <h2 id="card-heading">Card</h2>
      <article class="preview-card">
        <h3 dir="auto">${_text(project)}</h3>
        <p>A sample card using the generated card surface, border, and type pairing.</p>
        <button class="btn btn-primary" type="button">Continue</button>
      </article>
    </section>
    <section aria-labelledby="form-heading">
      <h2 id="form-heading">Form</h2>
      <form>
        <div class="field">
          <label for="preview-email">Email</label>
          <input id="preview-email" name="email" type="email" autocomplete="email" aria-describedby="preview-email-help">
          <p id="preview-email-help" class="help">Use your work address.</p>
        </div>
        <div class="field">
          <label for="preview-name">Display name</label>
          <input id="preview-name" name="name" type="text" value="Not a valid value" aria-invalid="true" aria-describedby="preview-name-error">
          <p id="preview-name-error" class="error">Enter a display name of at least two characters.</p>
        </div>
      </form>
    </section>
    <section aria-labelledby="style-heading">
      <h2 id="style-heading">Style, effects, anti-patterns</h2>
      <p><strong>Style:</strong> ${_text(_or(style_name, ''))}</p>
      <p><strong>Key effects:</strong> ${effects_html}</p>
      <h3>Anti-patterns</h3>
      <ul>
        ${anti_html}
      </ul>
    </section>
  </main>
</body>
</html>
`;
}

// Resolve where preview.html should be written (not used for temp files).
// Returns the path as a string (str(Path) in Python).
export function preview_destination(design_system, persist = false, output_dir = null) {
  const project_name = _or(_get(design_system, 'project_name'), 'default');
  const slug = safe_slug(project_name);
  if (pyTruthy(persist)) {
    const base_dir = pyTruthy(output_dir) ? pyPath(output_dir) : process.cwd();
    return pyPath(base_dir, 'design-system', slug, 'preview.html');
  }
  if (pyTruthy(output_dir)) {
    return pyPath(output_dir, 'preview.html');
  }
  throw new PyValueError('preview_destination requires persist or output_dir');
}

// Characters tempfile uses for its random names.
const _TEMP_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789_';

// tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", suffix=".html",
// prefix="design-system-preview-", delete=False) in tempfile.gettempdir():
// created exclusively with mode 0600 and a random name; returns [fd, name].
function _named_temporary_file(prefix, suffix) {
  const dir = resolvePath(tmpdir());
  for (let attempt = 0; attempt < 10000; attempt += 1) {
    let random = '';
    for (let i = 0; i < 8; i += 1) random += _TEMP_CHARS[randomInt(_TEMP_CHARS.length)];
    const name = pyPath(dir, `${prefix}${random}${suffix}`);
    try {
      return [openSync(name, 'wx', 0o600), name];
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  const error = new Error('No usable temporary file name found');
  error.code = 'EEXIST';
  throw error;
}

// Write preview.html. Follows persist path rules and --force semantics.
//
// With persist: design-system/<slug>/preview.html under output_dir or cwd.
// Without persist: --output-dir/preview.html, or a temp file when output_dir
// is omitted. Existing files are left untouched unless force is True.
export function write_preview_html(design_system, persist = false, output_dir = null, force = false) {
  const html = format_preview_html(design_system);

  if (!pyTruthy(persist) && !pyTruthy(output_dir)) {
    const [handle, name] = _named_temporary_file('design-system-preview-', '.html');
    try {
      const data = Buffer.from(html, 'utf8');
      let offset = 0;
      while (offset < data.length) offset += writeSync(handle, data, offset, data.length - offset);
      fsyncSync(handle);
    } finally {
      closeSync(handle);
    }
    return {
      status: 'success',
      preview_file: name,
      created_files: [name],
    };
  }

  const path = preview_destination(design_system, persist, output_dir);
  mkdirSync(pyPathParent(path), { recursive: true });
  try {
    _write_persisted_file(path, html, force);
  } catch (error) {
    // Python's FileExistsError.
    if (error?.code === 'EEXIST') {
      return {
        status: 'skipped_exists',
        preview_file: path,
        created_files: [],
        message: (
          `${path} already exists and was not modified. `
          + 'Re-run with force=True / --force to overwrite.'
        ),
      };
    }
    throw error;
  }
  return {
    status: 'success',
    preview_file: path,
    created_files: [path],
  };
}
