#!/usr/bin/env node
/*
Design System Generator - Aggregates search results and applies reasoning
to generate comprehensive design system recommendations.

JavaScript port of design_system.py (behaviour matches Python 3.9). Node 22.22+, built-in modules only.

Usage:
    import { generate_design_system } from './design-system.mjs';
    const result = generate_design_system("SaaS dashboard", "My Project");
    console.log(result.text);

    // With persistence (Master + Overrides pattern). Parameters are positional, in the Python order:
    // (query, project_name, output_format, persist, page, output_dir, variance, motion, density,
    //  force, preview, token_format, lang, direction, ui_direction)
    result = generate_design_system("SaaS dashboard", "My Project", "ascii", true, null, "/path/to/project");
    result.persistence  // {status: "success"|"skipped_exists", created_files: [...], ...}
    result = generate_design_system("SaaS dashboard", "My Project", "ascii", true, "dashboard", "/path/to/project");
*/

import {
  closeSync, existsSync, fsyncSync, linkSync, mkdirSync, openSync, renameSync, unlinkSync, writeSync,
} from 'node:fs';
import { randomInt } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  PyValueError, pyCasefold, pyCharIsDecimal, pyCharIsWide, pyCharIsZeroWidthCategory, pyFixed, pyInt,
  pyJsonDumps, pyLen, pyLjust, pyLower, pyLstrip, pyNowStamp, pyPath, pyPathName, pyPathParent, pyRe,
  pyReEscape, pyReadCsvDicts, pyRepr, pyRstrip, pyRtlLetterLang, pySlice, pySorted, pySplit, pyStr, pyStrip,
  pyTitle, pyTruthy, pyUpper,
} from './py-compat.mjs';
import { search, DATA_DIR } from './core.mjs';
import { apply_decision_rules, parse_decision_rules } from './reasoning-contract.mjs';
import { ArgumentParser } from './py-argparse.mjs';
import { pyPrint, runMain } from './py-compat.mjs';

// Python re-wraps sys.stdout/sys.stderr as UTF-8 on Windows (cp1252 default).
// Node always writes strings to stdout/stderr as UTF-8, so no equivalent is needed here.

// ============ PYTHON DICT HELPERS (JS only) ============

// True for a Python dict: a plain object or a Map (not an array, not null).
const _isDict = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
  && !(value instanceof Set);

// dict.get(key, default): the default only when the key is missing (a stored None stays None).
function _get(obj, key, dflt = null) {
  if (obj instanceof Map) return obj.has(key) ? obj.get(key) : dflt;
  if (obj !== null && obj !== undefined && Object.prototype.hasOwnProperty.call(obj, key)) {
    const value = obj[key];
    return value === undefined ? null : value;
  }
  return dflt;
}

// key in dict.
function _has(obj, key) {
  if (obj instanceof Map) return obj.has(key);
  return obj !== null && obj !== undefined && Object.prototype.hasOwnProperty.call(obj, key);
}

// dict.items().
function _items(obj) {
  if (obj instanceof Map) return [...obj.entries()];
  return Object.entries(obj);
}

// Python "a or b".
const _or = (a, b) => (pyTruthy(a) ? a : b);

// x is None (a missing value in JS is also None).
const _isNone = (value) => value === null || value === undefined;

// ============ CONFIGURATION ============
export const REASONING_FILE = 'ui-reasoning.csv';

export const _RTL_LANGUAGES = new Set(['ar', 'fa', 'he', 'ps', 'ur', 'yi']);

// High-frequency characters that exist in only one Chinese script. Characters
// shared by both scripts (e.g. 中, 文, 網 vs 网 aside) carry no signal and are
// ignored, so a query made only of shared characters stays plain "zh".
let _hansAll = new Set(Array.from(
  '们这个网页设计数据医疗电务应开关员级东车门问间时会对说经济产业实现发动学习书语读写图标'
  + '颜体买卖货购单订预约银统视频戏乐爱导仪盘录户册码钱价报赛运农资讯号线络机构际联简为与么'
  + '从进选择项题头显状态览浏链层类别处认证权隐护账结馆饭宾剧场画风洁质专职区块历诊费广亲',
));
export const _HANT_ONLY_CHARS = new Set(Array.from(
  '們這個網頁設計數據醫療電務應開關員級東車門問間時會對說經濟產業實現發動學習書語讀寫圖標'
  + '顏體買賣貨購單訂預約銀統視頻戲樂愛導儀盤錄戶冊碼錢價報賽運農資訊號線絡機構際聯簡為與麼'
  + '從進選擇項題頭顯狀態覽瀏鏈層類別處認證權隱護賬結館飯賓劇場畫風潔質專職區塊歷診費廣親',
).filter((ch) => !_hansAll.has(ch)));
_hansAll = new Set([..._hansAll].filter((ch) => !_HANT_ONLY_CHARS.has(ch)));
export const _HANS_ONLY_CHARS = _hansAll;
export const _HAN_RE = pyRe('[\\u3400-\\u4dbf\\u4e00-\\u9fff]');
export const _KANA_HANGUL_RE = pyRe('[\\u3040-\\u30ff\\uac00-\\ud7af]');

// Font pairing rows in typography.csv used for each Chinese script.
export const _CHINESE_TYPOGRAPHY = { hant: 'Chinese Traditional', hans: 'Chinese Simplified' };

// Return zh-Hant, zh-Hans or zh for Chinese text, None otherwise.
//
// Japanese (kana) and Korean (hangul) text is left alone. When both scripts
// are equally represented, or only shared characters appear, returns "zh".
export function _infer_chinese_lang(text) {
  text = pyStr(_or(text, ''));
  if (!_HAN_RE.search(text) || _KANA_HANGUL_RE.search(text)) {
    return null;
  }
  let hant = 0;
  let hans = 0;
  for (const ch of text) if (_HANT_ONLY_CHARS.has(ch)) hant += 1;
  for (const ch of text) if (_HANS_ONLY_CHARS.has(ch)) hans += 1;
  if (hant > hans) {
    return 'zh-Hant';
  }
  if (hans > hant) {
    return 'zh-Hans';
  }
  return 'zh';
}

// Map a BCP 47 tag to "hant" / "hans" (None when not a scripted Chinese tag).
export function _chinese_script(lang) {
  const parts = pyStr(_or(lang, '')).replaceAll('_', '-').split('-').filter((p) => p).map((p) => pyLower(p));
  if (parts.length === 0 || parts[0] !== 'zh') {
    return null;
  }
  const rest = parts.slice(1);
  if (parts.includes('hant') || rest.some((p) => ['tw', 'hk', 'mo'].includes(p))) {
    return 'hant';
  }
  if (parts.includes('hans') || rest.some((p) => ['cn', 'sg', 'my'].includes(p))) {
    return 'hans';
  }
  return null;
}

// Resolve preview language and direction; only letters count for inference.
// Returns [lang, direction] (a Python tuple).
export function resolve_preview_locale(text, lang = null, direction = null) {
  if (pyTruthy(lang)) {
    const default_direction = _RTL_LANGUAGES.has(pyLower(lang.split('-')[0])) ? 'rtl' : 'ltr';
    return [lang, _or(direction, default_direction)];
  }

  for (const character of text) {
    // isalpha() and bidirectional R/AL; the unicodedata name gives the language.
    const inferred_lang = pyRtlLetterLang(character);
    if (inferred_lang === null) {
      continue;
    }
    return [inferred_lang, _or(direction, 'rtl')];
  }

  const chinese_lang = _infer_chinese_lang(text);
  if (pyTruthy(chinese_lang)) {
    return [chinese_lang, _or(direction, 'ltr')];
  }
  return ['en', _or(direction, 'ltr')];
}

export const SEARCH_CONFIG = {
  product: { max_results: 1 },
  style: { max_results: 3 },
  color: { max_results: 5 },
  landing: { max_results: 2 },
  typography: { max_results: 2 },
};

// Tuples of (label, key, css_var).
export const SEMANTIC_COLOR_ENTRIES = [
  ['Primary', 'primary', '--color-primary'],
  ['On Primary', 'on_primary', '--color-on-primary'],
  ['Secondary', 'secondary', '--color-secondary'],
  ['On Secondary', 'on_secondary', '--color-on-secondary'],
  ['Accent/CTA', 'accent', '--color-accent'],
  ['On Accent/CTA', 'on_accent', '--color-on-accent'],
  ['Background', 'background', '--color-background'],
  ['Foreground', 'foreground', '--color-foreground'],
  ['Card', 'card', '--color-card'],
  ['Card Foreground', 'card_foreground', '--color-card-foreground'],
  ['Muted', 'muted', '--color-muted'],
  ['Muted Foreground', 'muted_foreground', '--color-muted-foreground'],
  ['Border', 'border', '--color-border'],
  ['Destructive', 'destructive', '--color-destructive'],
  ['On Destructive', 'on_destructive', '--color-on-destructive'],
  ['Ring', 'ring', '--color-ring'],
];

// ============ DESIGN DIALS (1-10) ============
// Inspired by taste-skill's DESIGN_VARIANCE / MOTION_INTENSITY / VISUAL_DENSITY
// knobs: three optional 1-10 sliders that bias the existing query-based search
// instead of replacing it. Each dial buckets into a low/mid/high tier.
export const DIAL_TIERS = {
  variance: [
    [1, 3, { label: 'Centered / Minimal', style_keywords: ['Minimalism', 'Exaggerated Minimalism', 'centered', 'symmetric', 'grid-based'] }],
    [4, 7, { label: 'Balanced / Modern', style_keywords: ['modern', 'structured', 'balanced'] }],
    [8, 10, { label: 'Bold / Asymmetric', style_keywords: ['Brutalism', 'Bento Grids', 'asymmetric', 'experimental'] }],
  ],
  motion: [
    [1, 3, { label: 'Subtle', tier: 'Subtle' }],
    [4, 7, { label: 'Standard', tier: 'Standard' }],
    [8, 10, { label: 'Complex', tier: 'Complex' }],
  ],
  density: [
    [1, 3, { label: 'Spacious', spacing: { xs: '4px', sm: '8px', md: '24px', lg: '32px', xl: '48px', '2xl': '64px', '3xl': '96px' } }],
    [4, 7, { label: 'Standard', spacing: { xs: '4px', sm: '8px', md: '16px', lg: '24px', xl: '32px', '2xl': '48px', '3xl': '64px' } }],
    [8, 10, { label: 'Dense / Dashboard', spacing: { xs: '2px', sm: '4px', md: '8px', lg: '12px', xl: '16px', '2xl': '24px', '3xl': '32px' } }],
  ],
};

// Bucket a 1-10 dial value into its tier config. Returns None if value is None.
export function _resolve_dial(dial_name, value) {
  if (_isNone(value)) {
    return null;
  }
  value = Math.max(1, Math.min(10, pyInt(value)));
  for (const [lo, hi, info] of DIAL_TIERS[dial_name]) {
    if (lo <= value && value <= hi) {
      return { ...info, value };
    }
  }
  return null;
}

// ============ DENSE / INTERNAL APP-SHELL COHERENCE ============
export const _HIGH_DENSITY_THRESHOLD = 7;

export const _INTERNAL_TOOL_QUERY_MARKERS = [
  'admin', 'back-office', 'back office', 'backoffice', 'operations',
  'dispatch', 'erp', 'internal tool', 'console', 'workbench',
  'control panel',
];

export const _LANDING_QUERY_MARKERS = [
  'landing', 'landing page', 'marketing', 'homepage', 'home page',
  'waitlist', 'coming soon',
];

export const _BLUR_HEAVY_STYLE_MARKERS = [
  'glassmorphism', 'liquid glass', 'spatial ui', 'frosted glass',
  'backdrop blur', 'backdrop-blur', 'optical glass',
];

export const _DENSE_APP_STYLE_PRIORITY = [
  'Data-Dense Dashboard',
  'Flat Design',
  'Minimalism & Swiss Style',
  'Real-Time Monitoring',
];

export const _LANDING_PATTERN_MARKERS = [
  'landing', 'hero', 'cta', 'conversion', 'funnel', 'waitlist',
  'lead magnet', 'webinar', 'pricing',
];

export const _APP_SHELL_PATTERN = {
  'Pattern Name': 'App Shell (Sidebar + Filterable Data Table + Detail Panel)',
  'Section Order': (
    'Sidebar / Top Navigation > Filter & Search Bar > KPI / Status Strip > '
    + 'Primary Data Table > Detail Panel'
  ),
  'Primary CTA Placement': 'Toolbar action buttons (no marketing hero or trial CTA)',
  'Color Strategy': 'High-contrast neutral surfaces, crisp 1px borders, semantic status badges',
  'Conversion Optimization': (
    'Internal application workflow — optimize for scan speed, keyboard navigation, '
    + 'and data density rather than marketing conversion.'
  ),
};

export function _matches_phrase(text, markers) {
  if (!pyTruthy(text)) {
    return false;
  }
  const lower = pyLower(text);
  return markers.some((m) => pyRe('\\b' + pyReEscape(m) + '\\b').search(lower) !== null);
}

// Return True when the density dial (>=7) or internal-tool query terms signal a dense internal app.
export function _query_wants_app_shell(query, density = null) {
  if (!_isNone(density) && density >= _HIGH_DENSITY_THRESHOLD) {
    return true;
  }
  if (_matches_phrase(query, _LANDING_QUERY_MARKERS)) {
    return false;
  }
  return _matches_phrase(query, _INTERNAL_TOOL_QUERY_MARKERS);
}

// Return True when high density (>=7) or internal-tool query terms should exclude blur-heavy styles.
export function _query_wants_dense_style(query, density = null) {
  return _query_wants_app_shell(query, density);
}

// Return True when a style relies on glass/blur translucency unsuitable for dense tables.
export function _style_is_blur_heavy(style) {
  if (!pyTruthy(style)) {
    return false;
  }
  const haystack = pyLower(['Style Category', 'Style ID', 'Keywords', 'Effects & Animation']
    .map((field) => pyStr(_or(_get(style, field, ''), '')))
    .join(' '));
  return _BLUR_HEAVY_STYLE_MARKERS.some((marker) => haystack.includes(marker));
}

// Return True when a pattern row describes a marketing/landing structure.
export function _pattern_is_landing(pattern_row, fallback_name = '') {
  const row = _or(pattern_row, {});
  const haystack = pyLower([
    _get(row, 'Pattern Name', fallback_name),
    _get(row, 'Section Order', ''),
  ].map((v) => pyStr(_or(v, ''))).join(' '));
  return _LANDING_PATTERN_MARKERS.some((marker) => haystack.includes(marker));
}

// Report any remaining tension between requested dials and the resolved style.
export function _collect_dial_conflicts(density_info, style) {
  const conflicts = [];
  if (pyTruthy(density_info) && density_info.value >= _HIGH_DENSITY_THRESHOLD && _style_is_blur_heavy(style)) {
    const style_name = _get(_or(style, {}), 'Style Category', 'selected style');
    conflicts.push(
      `Density ${pyStr(density_info.value)}/10 (${pyStr(density_info.label)}) conflicts with `
      + `blur-heavy style '${pyStr(style_name)}'; prefer opaque surfaces and crisp 1px borders on dense tables.`,
    );
  }
  return conflicts;
}

// ============ COLOR MODE RESOLUTION ============
// Style, palette and anti-patterns are resolved from separate CSVs. Without a
// shared notion of "which mode did we land on", a dark-primary style can be
// paired with a light palette and a "don't use dark mode" anti-pattern.

// Phrases in styles.csv "Light Mode ✓" / "Dark Mode ✓" that mark a style as
// dark-first rather than merely dark-capable ("✓ Full" means both work).
export const _DARK_PRIMARY_MARKERS = [
  'dark mode primary', 'dark primary', 'dark-only', 'dark only',
  'dark preferred', 'dark focused', 'dark-first', 'dark rich',
  'light mode only as exception',
];

// Query phrases that are an explicit request for a dark theme.
export const _DARK_QUERY_MARKERS = [
  'dark mode', 'dark theme', 'dark ui', 'dark-mode', 'darkmode',
  'night mode', 'midnight', 'oled', 'amoled',
];

export const _THEME_QUERY_RE = pyRe(
  '\\b(?:(?P<negated>no|not|without|avoid)\\s+(?:(?:use|using|a)\\s+)?)?'
  + '(?:(?P<light>light[\\s-]+(?:modes?|themes?|ui))|'
  + 'dark[\\s-]*(?:modes?|themes?|ui)|night[\\s-]+mode)\\b',
  'i',
);

// Anti-pattern clauses that contradict a resolved dark mode.
export const _DARK_ANTI_PATTERN_MARKERS = ['dark mode', 'dark modes', 'dark theme'];
export const _LIGHT_DEFAULT_ANTI_PATTERNS = new Set(['light mode', 'light mode default', 'light mode by default']);

// Relative luminance below which a Background hex counts as a dark surface.
// #1F2937 (the lightest dark background in colors.csv) sits at ~0.026 and
// #E8ECF1 (the darkest light background) at ~0.79, so the gap is wide.
export const _DARK_BACKGROUND_MAX_LUMINANCE = 0.18;

// int(text, 16) as Python parses it: surrounding whitespace, a sign, a 0x prefix,
// underscores between digits and Unicode decimal digits. Throws PyValueError otherwise.
function _int16(text) {
  const fail = () => new PyValueError(`invalid literal for int() with base 16: ${pyRepr(text)}`);
  let s = pyStrip(text);
  let sign = 1;
  if (s.startsWith('+') || s.startsWith('-')) {
    if (s[0] === '-') sign = -1;
    s = s.slice(1);
  }
  let digits = Array.from(s);
  let prefixed = false;
  if (digits.length >= 2 && digits[0] === '0' && (digits[1] === 'x' || digits[1] === 'X')) {
    digits = digits.slice(2);
    prefixed = true;
  }
  if (digits.length === 0) throw fail();
  let value = 0;
  let lastUnderscore = !prefixed; // a leading "_" is only allowed right after the prefix
  let sawDigit = false;
  for (const ch of digits) {
    if (ch === '_') {
      if (lastUnderscore) throw fail();
      lastUnderscore = true;
      continue;
    }
    let d;
    if (/^[0-9a-fA-F]$/.test(ch)) d = parseInt(ch, 16);
    else if (pyCharIsDecimal(ch)) d = pyInt(ch);
    else throw fail();
    value = value * 16 + d;
    lastUnderscore = false;
    sawDigit = true;
  }
  if (!sawDigit || lastUnderscore) throw fail();
  return sign * value;
}

// WCAG relative luminance of a #RRGGBB string, or None if unparseable.
export function _relative_luminance(hex_color) {
  if (!pyTruthy(hex_color)) {
    return null;
  }
  let value = pyLstrip(pyStrip(hex_color), '#');
  if (pyLen(value) === 3) {
    value = Array.from(value).map((c) => c + c).join('');
  }
  if (pyLen(value) !== 6) {
    return null;
  }
  let channels;
  try {
    channels = [0, 2, 4].map((i) => _int16(pySlice(value, i, i + 2)) / 255);
  } catch (error) {
    if (error instanceof PyValueError) return null;
    throw error;
  }
  const linear = channels.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

// True when a colors.csv row's Background is a dark surface.
export function _palette_is_dark(palette) {
  const luminance = _relative_luminance(_get(_or(palette, {}), 'Background', ''));
  return luminance !== null && luminance < _DARK_BACKGROUND_MAX_LUMINANCE;
}

// WCAG contrast ratio for two hex colors, or None if either is invalid.
export function _contrast_ratio(first, second) {
  const first_luminance = _relative_luminance(first);
  const second_luminance = _relative_luminance(second);
  if (first_luminance === null || second_luminance === null) {
    return null;
  }
  const lighter = Math.max(first_luminance, second_luminance);
  const darker = Math.min(first_luminance, second_luminance);
  return (lighter + 0.05) / (darker + 0.05);
}

// True when a styles.csv row describes itself as dark-first.
export function _style_is_dark_primary(style) {
  if (!pyTruthy(style)) {
    return false;
  }
  const preferred_mode = pyLower(pyStrip(_get(style, 'Preferred Mode', '')));
  if (preferred_mode === 'dark' || preferred_mode === 'light') {
    return preferred_mode === 'dark';
  }
  if (_get(style, 'Light Mode ✓') === 'not-recommended'
      && _get(style, 'Dark Mode ✓') === 'supported') {
    return true;
  }
  const declared = pyLower(`${pyStr(_get(style, 'Light Mode ✓', ''))} ${pyStr(_get(style, 'Dark Mode ✓', ''))}`);
  return _DARK_PRIMARY_MARKERS.some((marker) => declared.includes(marker));
}

// True when the query explicitly asks for a dark theme.
export function _query_wants_dark(query) {
  const lowered = pyLower(_or(query, ''));
  // Anchor at a word start so "homeschooled" or "water-cooled" is not "oled".
  return _DARK_QUERY_MARKERS.some((marker) => pyRe('(?<!\\w)' + pyReEscape(marker)).search(lowered) !== null);
}

// Separate an explicit light-only request from the product search terms.
export function _light_mode_search_query(query) {
  query = _or(query, '');
  const requests = [..._THEME_QUERY_RE.finditer(query)].filter((match) => !pyTruthy(match.group('negated')));
  if (requests.length === 0 || requests.some((match) => !pyTruthy(match.group('light')))) {
    return null;
  }
  return pyStrip(_THEME_QUERY_RE.sub(' ', query));
}

export function _style_suits_light_mode(style) {
  return !_style_is_dark_primary(style) && _get(style, 'Light Mode ✓') !== 'not-recommended';
}

// Resolve the mode the rest of the output has to agree with.
export function _resolve_color_mode(query, style) {
  if (_query_wants_dark(query) || _style_is_dark_primary(style)) {
    return 'dark';
  }
  return 'light';
}

// Keep product brand tokens while deriving accessible dark surfaces.
export function _derive_dark_palette(palette) {
  const derived = { ...palette };
  const background = '#0F172A';
  const ring_candidates = [
    _get(palette, 'Ring'), _get(palette, 'Accent'), _get(palette, 'Primary'),
    '#60A5FA',
  ];
  let ring = '#60A5FA';
  for (const candidate of ring_candidates) {
    if (_or(_contrast_ratio(candidate, background), 0) >= 3) {
      ring = candidate;
      break;
    }
  }
  Object.assign(derived, {
    Background: background,
    Foreground: '#F8FAFC',
    Card: '#111827',
    'Card Foreground': '#F8FAFC',
    Muted: '#1E293B',
    'Muted Foreground': '#CBD5E1',
    Border: '#334155',
    Ring: ring,
    _mode_derivation: 'derived-dark',
  });
  return derived;
}

// Keep the product colors and replace dark semantic surfaces with light ones.
export function _derive_light_palette(palette) {
  return {
    ...palette,
    Background: '#F8FAFC',
    Foreground: '#0F172A',
    Card: '#FFFFFF',
    'Card Foreground': '#0F172A',
    Muted: '#E2E8F0',
    'Muted Foreground': '#334155',
    Border: '#CBD5E1',
    Ring: '#2563EB',
    Notes: "Light surfaces with the product palette's accent colors",
    _mode_derivation: 'derived-light',
  };
}

// Pick the highest-ranked palette matching the resolved mode.
//
// Explicit light requests need light surfaces. Implicit light keeps the
// existing top-hit behavior.
// Falls back to the top hit when the data has no matching ramp.
// Python keyword-only argument: options object { explicit_light = false }.
export function _select_palette_for_mode(palettes, mode, category = null, { explicit_light = false } = {}) {
  if (!pyTruthy(palettes)) {
    return {};
  }
  const category_palette = palettes.find((palette) => _get(palette, 'Product Type') === category) ?? null;
  if (explicit_light) {
    const palette = _or(category_palette, palettes.find((row) => !_palette_is_dark(row)) ?? palettes[0]);
    return _palette_is_dark(palette) ? _derive_light_palette(palette) : palette;
  }
  if (pyTruthy(category_palette)) {
    if (mode === 'dark' && !_palette_is_dark(category_palette)) {
      return _derive_dark_palette(category_palette);
    }
    return category_palette;
  }
  if (mode === 'dark') {
    for (const palette of palettes) {
      if (_palette_is_dark(palette)) {
        return palette;
      }
    }
  }
  return palettes[0];
}

// Drop advice that directly contradicts the chosen color mode.
// Python keyword-only argument: options object { explicit_light = false }.
export function _filter_anti_patterns_for_mode(anti_patterns, mode, { explicit_light = false } = {}) {
  if (explicit_light) {
    return _or(anti_patterns, '').split('+')
      .filter((clause) => pyStrip(clause) && !_LIGHT_DEFAULT_ANTI_PATTERNS.has(pyLower(pyStrip(clause))))
      .map((clause) => pyStrip(clause))
      .join(' + ');
  }
  if (mode !== 'dark' || !pyTruthy(anti_patterns)) {
    return anti_patterns;
  }
  const kept = anti_patterns.split('+').filter(
    (clause) => !_DARK_ANTI_PATTERN_MARKERS.some((marker) => pyLower(clause).includes(marker)),
  );
  return kept.filter((clause) => pyStrip(clause)).map((clause) => pyStrip(clause)).join(' + ');
}

// Light/dark support labels that agree with the product's anti-patterns.
//
// A light result keeps its "avoid dark mode" clause, so a dark-capable style
// must not read as a plain "Dark supported" next to it. Returns [light, dark].
export function _mode_support_labels(style, anti_patterns) {
  const light = _get(style, 'light_mode', '');
  let dark = _get(style, 'dark_mode', '');
  const avoids_dark = _DARK_ANTI_PATTERN_MARKERS.some(
    (marker) => pyLower(_or(anti_patterns, '')).includes(marker),
  );
  if (pyTruthy(dark) && dark !== 'not-recommended' && avoids_dark) {
    dark = `${pyStr(dark)}, but avoid for this product`;
  }
  return [light, dark];
}

// Primary for outline-button text when it is readable, else the foreground.
export function _button_outline_text_color(colors) {
  const primary = _get(colors, 'primary', '#2563EB');
  const background = _get(colors, 'background', '#FFFFFF');
  if (_or(_contrast_ratio(primary, background), 0) >= 4.5) {
    return primary;
  }
  return _or(_get(colors, 'foreground'), primary);
}

// ============ DESIGN SYSTEM GENERATOR ============
// Generates design system recommendations from aggregated searches.
export class DesignSystemGenerator {
  constructor() {
    this.reasoning_data = this._load_reasoning();
    this.style_data = this._load_styles();
    this.style_lookup = DesignSystemGenerator._build_style_lookup(this.style_data);
    this.landing_lookup = this._load_landing_patterns();
  }

  // Load reasoning rules from CSV.
  _load_reasoning() {
    const filepath = pyPath(DATA_DIR, REASONING_FILE);
    if (!existsSync(filepath)) {
      return [];
    }
    return pyReadCsvDicts(filepath);
  }

  _load_styles() {
    const filepath = pyPath(DATA_DIR, 'styles.csv');
    if (!existsSync(filepath)) {
      return [];
    }
    return pyReadCsvDicts(filepath);
  }

  // Return the typography.csv row with this Font Pairing Name ({} if absent).
  static _typography_row(pairing_name) {
    const filepath = pyPath(DATA_DIR, 'typography.csv');
    if (!existsSync(filepath)) {
      return {};
    }
    for (const row of pyReadCsvDicts(filepath)) {
      if (pyCasefold(pyStrip(_get(row, 'Font Pairing Name', ''))) === pyCasefold(pairing_name)) {
        return row;
      }
    }
    return {};
  }

  // Lookup from casefolded Pattern ID / Pattern Name / alias to the landing.csv row (a Map).
  _load_landing_patterns() {
    const filepath = pyPath(DATA_DIR, 'landing.csv');
    if (!existsSync(filepath)) {
      return new Map();
    }
    const lookup = new Map();
    for (const row of pyReadCsvDicts(filepath)) {
      const identities = [_get(row, 'Pattern ID', ''), _get(row, 'Pattern Name', '')];
      identities.push(..._get(row, 'Aliases', '').split('|'));
      for (const identity of identities) {
        if (pyStrip(identity)) {
          lookup.set(pyCasefold(pyStrip(identity)), row);
        }
      }
    }
    return lookup;
  }

  // Lookup from casefolded Style ID / Style Category / alias to the styles.csv row (a Map).
  static _build_style_lookup(styles) {
    const lookup = new Map();
    for (const style of styles) {
      const keys = [_get(style, 'Style ID', ''), _get(style, 'Style Category', '')];
      keys.push(..._get(style, 'Aliases', '').split('|'));
      for (const key of keys) {
        if (pyStrip(key)) {
          lookup.set(pyCasefold(pyStrip(key)), style);
        }
      }
    }
    return lookup;
  }

  _resolve_style(reference) {
    let style = _get(this.style_lookup, pyCasefold(pyStrip(pyStr(_or(reference, '')))), {});
    const seen = new Set();
    while (pyTruthy(style) && _get(style, 'Status', 'active') === 'deprecated') {
      const style_id = _get(style, 'Style ID', '');
      const parent_id = _get(style, 'Parent Style ID', '');
      if (!pyTruthy(parent_id) || seen.has(style_id)) {
        return {};
      }
      seen.add(style_id);
      style = _get(this.style_lookup, pyCasefold(parent_id), {});
    }
    return style;
  }

  // Execute searches across multiple domains.
  _multi_domain_search(query, category, reasoning, style_priority = null) {
    const results = {};
    const constraints = _get(reasoning, 'constraints', [])
      .map((item) => item.replaceAll('-', ' '))
      .join(' ');
    const resolved_query = [query, category, constraints].filter((part) => pyTruthy(part)).join(' ');
    for (const [domain, config] of Object.entries(SEARCH_CONFIG)) {
      if (domain === 'style' && pyTruthy(style_priority)) {
        const priority_query = style_priority.slice(0, 2).join(' ');
        results[domain] = search(
          `${resolved_query} ${priority_query}`, domain, config.max_results);
      } else if (domain === 'color') {
        results[domain] = search(
          `${pyStr(_get(reasoning, 'color_mood', ''))} ${resolved_query}`,
          domain, config.max_results);
      } else if (domain === 'landing') {
        // The reasoning pattern is the landing query contract. Mixing the
        // product prompt into it can push token coverage below the
        // abstention threshold even when the pattern names an exact row.
        const pattern = _get(reasoning, 'pattern', '');
        const landing_query = _has(this.landing_lookup, pyCasefold(pattern)) ? pattern : (
          `${pattern} ${resolved_query}`
        );
        results[domain] = search(
          _or(landing_query, query), domain, config.max_results);
      } else if (domain === 'typography') {
        results[domain] = search(
          `${pyStr(_get(reasoning, 'typography_mood', ''))} ${resolved_query}`,
          domain, config.max_results);
      } else {
        results[domain] = search(query, domain, config.max_results);
      }
    }
    return results;
  }

  // Find matching reasoning rule for a category.
  _find_reasoning_rule(category) {
    const category_lower = pyCasefold(pyStrip(category));
    for (const rule of this.reasoning_data) {
      if (pyCasefold(pyStrip(_get(rule, 'UI_Category', ''))) === category_lower) {
        return rule;
      }
    }
    return {};
  }

  // Apply reasoning rules to search results.
  _apply_reasoning(category, query) {
    const rule = this._find_reasoning_rule(category);

    if (!pyTruthy(rule)) {
      return {
        pattern: 'Hero + Features + CTA',
        style_priority: ['Minimalism', 'Flat Design'],
        color_mood: 'Professional',
        typography_mood: 'Clean',
        key_effects: 'Subtle hover transitions',
        anti_patterns: '',
        decision_rules: {},
        activated_rules: [],
        constraints: [],
        preferred_mode: null,
        is_default: true,
        severity: 'MEDIUM',
      };
    }

    const decision_rules = parse_decision_rules(_get(rule, 'Decision_Rules', '{}'));
    const applied = apply_decision_rules(decision_rules, query);
    const style_priority = _get(rule, 'Style_Priority', '').split('+').map((s) => pyStrip(s));
    const applied_style_names = applied.style_ids.map(
      (style_id) => _get(this._resolve_style(style_id), 'Style Category', style_id),
    );

    return {
      pattern: _or(applied.pattern, _get(rule, 'Recommended_Pattern', '')),
      style_priority: [...applied_style_names, ...style_priority],
      color_mood: _get(rule, 'Color_Mood', ''),
      typography_mood: _get(rule, 'Typography_Mood', ''),
      key_effects: _get(rule, 'Key_Effects', ''),
      anti_patterns: _get(rule, 'Anti_Patterns', ''),
      decision_rules,
      activated_rules: applied.activated,
      constraints: applied.constraints,
      preferred_mode: applied.mode,
      is_default: false,
      severity: _get(rule, 'Severity', 'MEDIUM'),
    };
  }

  // Select best matching result based on priority keywords.
  _select_best_match(results, priority_keywords, exclude_blur = false) {
    if (!pyTruthy(results)) {
      return {};
    }

    const filtered = exclude_blur ? results.filter((r) => !_style_is_blur_heavy(r)) : results;
    const candidate_results = _or(filtered, results);

    if (!pyTruthy(priority_keywords)) {
      return candidate_results[0];
    }

    // Canonical reasoning has authority over lexical candidates. Returning
    // the resolved row directly prevents a platform variant in BM25 top-3
    // from displacing the explicit family recommendation.
    for (const priority of priority_keywords) {
      const resolved = this._resolve_style(priority);
      if (pyTruthy(resolved) && _get(resolved, 'Status', 'active') !== 'deprecated') {
        if (exclude_blur && _style_is_blur_heavy(resolved)) {
          continue;
        }
        return { ...resolved };
      }
    }

    // Second: score by keyword match in all fields
    const tokenRe = pyRe('[a-z0-9]+');
    const scored = [];
    for (const result of candidate_results) {
      // str(result).lower(): the dict's Python repr.
      const result_str = pyLower(pyRepr(result));
      let score = 0;
      for (const kw of priority_keywords) {
        // Sets are only tested for subset, intersection and any(): no iteration-order dependence.
        const kw_tokens = new Set(tokenRe.findall(pyLower(kw)));
        const name_tokens = new Set(tokenRe.findall(pyLower(_get(result, 'Style Category', ''))));
        if (kw_tokens.size > 0 && [...kw_tokens].every((t) => name_tokens.has(t))) {
          score += 10;
        } else if (new Set(tokenRe.findall(pyLower(_get(result, 'Keywords', '')))).intersection(kw_tokens).size > 0) {
          score += 3;
        } else if ([...kw_tokens].some((token) => result_str.includes(token))) {
          score += 1;
        }
      }
      scored.push([score, result]);
    }

    const sorted = pySorted(scored, (x) => x[0], true);
    return sorted.length > 0 && sorted[0][0] > 0 ? sorted[0][1] : candidate_results[0];
  }

  // Extract results list from search result dict.
  _extract_results(search_result) {
    return _get(search_result, 'results', []);
  }

  // Generate complete design system recommendation.
  //
  // variance/motion/density are optional 1-10 dials (see DIAL_TIERS) that bias
  // style selection, pull in a matching motion.csv snippet, and override the
  // spacing scale, without changing behavior when left unset.
  generate(query, project_name = null, variance = null, motion = null, density = null,
    lang = null, direction = null, ui_direction = null) {
    const variance_info = _resolve_dial('variance', variance);
    const motion_info = _resolve_dial('motion', motion);
    const density_info = _resolve_dial('density', density);
    const light_mode_query = _light_mode_search_query(query);
    const explicit_light = light_mode_query !== null;
    const search_query = explicit_light ? light_mode_query : query;

    // Step 1: First search product to get category
    const product_result = search(search_query, 'product', 1);
    const product_results = _get(product_result, 'results', []);
    let category = 'General';
    if (pyTruthy(product_results)) {
      category = _get(product_results[0], 'Product Type', 'General');
    }

    // Step 2: Get reasoning rules for this category
    const reasoning = this._apply_reasoning(category, query);
    const style_priority = _get(reasoning, 'style_priority', []);

    // DESIGN_VARIANCE dial: bias style retrieval/selection toward
    // centered-minimal (low) or bold-asymmetric (high) keywords.
    let effective_style_priority = [...style_priority];
    if (pyTruthy(variance_info)) {
      effective_style_priority = [...variance_info.style_keywords, ...effective_style_priority];
    }

    const density_value = pyTruthy(density_info) ? density_info.value : null;
    const dense_app_mode = _query_wants_app_shell(query, density_value);
    const exclude_blur_styles = _query_wants_dense_style(query, density_value);
    if (exclude_blur_styles) {
      // Exclude blur-heavy priorities while keeping existing non-blur
      // product priorities ahead of dense/flat/minimal fallbacks.
      const filtered_priority = effective_style_priority.filter(
        (kw) => !_style_is_blur_heavy(_or(this._resolve_style(kw), { 'Style Category': kw })),
      );
      effective_style_priority = [...filtered_priority, ..._DENSE_APP_STYLE_PRIORITY];
    }
    if (explicit_light) {
      effective_style_priority = effective_style_priority.filter(
        (keyword) => _style_suits_light_mode(this._resolve_style(keyword)),
      );
    }

    // Step 3: Multi-domain search with style priority hints
    const search_results = this._multi_domain_search(
      search_query, category, reasoning, effective_style_priority);
    search_results.product = product_result; // Reuse product search

    // Step 4: Select best matches from each domain using priority
    let style_results = this._extract_results(_get(search_results, 'style', {}));
    if (explicit_light) {
      style_results = style_results.filter((style) => _style_suits_light_mode(style));
      if (style_results.length === 0) {
        style_results = [this._resolve_style('minimalism-and-swiss-style')];
      }
    }
    const color_results = this._extract_results(_get(search_results, 'color', {}));
    const typography_results = this._extract_results(_get(search_results, 'typography', {}));
    const landing_results = this._extract_results(_get(search_results, 'landing', {}));

    const best_style = this._select_best_match(
      style_results, effective_style_priority, exclude_blur_styles,
    );
    // Resolve the mode from the style + query first, then pick a palette that
    // agrees with it. Ranking colors independently is what let a dark-primary
    // style ship with a light background.
    const preferred_mode = _get(reasoning, 'preferred_mode');
    const color_mode = explicit_light ? 'light' : (
      pyTruthy(preferred_mode) ? preferred_mode : _resolve_color_mode(query, best_style)
    );
    const best_color = _select_palette_for_mode(
      color_results, color_mode, category, { explicit_light });
    let best_typography = pyTruthy(typography_results) ? typography_results[0] : {};

    let [preview_lang, preview_direction] = resolve_preview_locale(query, lang);
    if (!pyTruthy(lang) && !pyTruthy(ui_direction) && preview_lang === 'en' && pyTruthy(project_name)) {
      [preview_lang, preview_direction] = resolve_preview_locale(project_name);
    }
    // A Chinese UI needs CJK fonts; the mood-ranked Latin pairing cannot render it.
    const chinese_script = _chinese_script(preview_lang);
    if (pyTruthy(chinese_script)) {
      best_typography = _or(DesignSystemGenerator._typography_row(
        _CHINESE_TYPOGRAPHY[chinese_script]), best_typography);
    }
    let best_landing = landing_results.find(
      (row) => _get(row, 'Pattern Name') === _get(reasoning, 'pattern'),
    );
    if (best_landing === undefined) {
      best_landing = pyTruthy(landing_results) ? landing_results[0] : {};
    }
    let pattern_derivation = null;
    let resolved_pattern = best_landing;
    if (dense_app_mode && _pattern_is_landing(best_landing, _get(reasoning, 'pattern', ''))) {
      resolved_pattern = _APP_SHELL_PATTERN;
      pattern_derivation = 'app_shell';
    }
    const dial_conflicts = _collect_dial_conflicts(density_info, best_style);

    // MOTION_INTENSITY dial: pull a matching GSAP skeleton from motion.csv
    // (domain key is "gsap", not "motion" - PR #296 already owns the "motion"
    // domain for Emil Kowalski's motion-design principles, motion-principles.csv).
    let motion_snippet = {};
    if (pyTruthy(motion_info)) {
      const motion_result = search(`${query} ${pyStr(motion_info.tier)}`, 'gsap', 5);
      const motion_matches = _get(motion_result, 'results', []);
      const tiered = motion_matches.filter((m) => _get(m, 'Intensity Tier') === motion_info.tier);
      if (tiered.length > 0) {
        motion_snippet = tiered[0];
      } else if (pyTruthy(motion_matches)) {
        motion_snippet = motion_matches[0];
      }
    }

    // Step 5: Build final recommendation
    // Combine effects from both reasoning and style search
    const style_effects = _get(best_style, 'Effects & Animation', '');
    const reasoning_effects = _get(reasoning, 'key_effects', '');
    const combined_effects = pyTruthy(style_effects) ? style_effects : reasoning_effects;

    const effective_direction = _or(direction, preview_direction);
    const effective_ui_direction = _or(ui_direction, effective_direction);

    return {
      project_name: _or(project_name, pyUpper(query)),
      lang: preview_lang,
      direction: effective_direction,
      ui_direction: effective_ui_direction,
      category,
      pattern: {
        name: _get(resolved_pattern, 'Pattern Name', _get(reasoning, 'pattern', 'Hero + Features + CTA')),
        sections: _get(resolved_pattern, 'Section Order', 'Hero > Features > CTA'),
        cta_placement: _get(resolved_pattern, 'Primary CTA Placement', 'Above fold'),
        color_strategy: _get(resolved_pattern, 'Color Strategy', ''),
        conversion: _get(resolved_pattern, 'Conversion Optimization', ''),
      },
      style: {
        id: _get(best_style, 'Style ID', 'minimalism-and-swiss-style'),
        name: _get(best_style, 'Style Category', 'Minimalism'),
        type: _get(best_style, 'Type', 'General'),
        effects: style_effects,
        keywords: _get(best_style, 'Keywords', ''),
        best_for: _get(best_style, 'Best For', ''),
        performance: _get(best_style, 'Performance', ''),
        accessibility: _get(best_style, 'Accessibility', ''),
        light_mode: _get(best_style, 'Light Mode ✓', ''),
        dark_mode: _get(best_style, 'Dark Mode ✓', ''),
      },
      colors: {
        primary: _get(best_color, 'Primary', '#2563EB'),
        on_primary: _get(best_color, 'On Primary', ''),
        secondary: _get(best_color, 'Secondary', '#3B82F6'),
        on_secondary: _get(best_color, 'On Secondary', ''),
        accent: _get(best_color, 'Accent', '#F97316'),
        on_accent: _get(best_color, 'On Accent', ''),
        background: _get(best_color, 'Background', '#F8FAFC'),
        foreground: _get(best_color, 'Foreground', '#1E293B'),
        card: _get(best_color, 'Card', ''),
        card_foreground: _get(best_color, 'Card Foreground', ''),
        muted: _get(best_color, 'Muted', ''),
        muted_foreground: _get(best_color, 'Muted Foreground', ''),
        border: _get(best_color, 'Border', ''),
        destructive: _get(best_color, 'Destructive', ''),
        on_destructive: _get(best_color, 'On Destructive', ''),
        ring: _get(best_color, 'Ring', ''),
        notes: _get(best_color, 'Notes', ''),
        // Keep legacy keys for backward compat in MASTER.md
        cta: _get(best_color, 'Accent', '#F97316'),
        text: _get(best_color, 'Foreground', '#1E293B'),
        on_cta: _get(best_color, 'On Accent', ''),
      },
      typography: {
        heading: _get(best_typography, 'Heading Font', 'Inter'),
        body: _get(best_typography, 'Body Font', 'Inter'),
        mood: _get(best_typography, 'Mood/Style Keywords', _get(reasoning, 'typography_mood', '')),
        best_for: _get(best_typography, 'Best For', ''),
        google_fonts_url: _get(best_typography, 'Google Fonts URL', ''),
        css_import: _get(best_typography, 'CSS Import', ''),
        tailwind_config: _get(best_typography, 'Tailwind Config', ''),
        category: _get(best_typography, 'Category', ''),
      },
      key_effects: combined_effects,
      anti_patterns: _filter_anti_patterns_for_mode(
        _get(reasoning, 'anti_patterns', ''), color_mode, { explicit_light },
      ),
      decision_rules: _get(reasoning, 'decision_rules', {}),
      activated_rules: _get(reasoning, 'activated_rules', []),
      constraints: _get(reasoning, 'constraints', []),
      reasoning_default: _get(reasoning, 'is_default', false),
      source_identities: {
        product: pyTruthy(product_results) ? category : null,
        reasoning: !pyTruthy(_get(reasoning, 'is_default')) ? category : null,
        style: _or(_get(best_style, 'Style ID'), _get(best_style, 'Style Category')),
        color: _get(best_color, 'Product Type'),
        typography: _get(best_typography, 'Font Pairing Name'),
        landing: _get(best_landing, 'Pattern Name'),
      },
      color_mode,
      source_derivations: {
        color_mode: _get(best_color, '_mode_derivation'),
        pattern: pattern_derivation,
      },
      severity: _get(reasoning, 'severity', 'MEDIUM'),
      dials: {
        variance: variance_info ? variance_info.value : null,
        variance_label: variance_info ? variance_info.label : null,
        motion: motion_info ? motion_info.value : null,
        motion_label: motion_info ? motion_info.label : null,
        density: density_info ? density_info.value : null,
        density_label: density_info ? density_info.label : null,
      },
      dial_conflicts,
      motion_snippet,
      spacing_scale: density_info ? density_info.spacing : null,
    };
  }
}

// ============ OUTPUT FORMATTERS ============
export const BOX_WIDTH = 90; // Wider box for more content

// Convert hex color to ANSI True Color swatch (██) with fallback.
export function hex_to_ansi(hex_color) {
  if (!pyTruthy(hex_color) || !hex_color.startsWith('#')) {
    return '';
  }
  const colorterm = process.env.COLORTERM ?? '';
  if (colorterm !== 'truecolor' && colorterm !== '24bit') {
    return '';
  }
  hex_color = pyLstrip(hex_color, '#');
  if (pyLen(hex_color) !== 6) {
    return '';
  }
  let r;
  let g;
  let b;
  try {
    [r, g, b] = [_int16(pySlice(hex_color, 0, 2)), _int16(pySlice(hex_color, 2, 4)), _int16(pySlice(hex_color, 4, 6))];
  } catch (error) {
    if (error instanceof PyValueError) return '';
    throw error;
  }
  return `\x1b[38;2;${r};${g};${b}m██\x1b[0m `;
}

// Python pattern r"\033\[[0-9;]*[A-Za-z]" (\033 is ESC).
export const _ANSI_ESCAPE_RE = pyRe('\x1b\\[[0-9;]*[A-Za-z]');

// Return terminal display column width for a single Unicode character.
export function _char_display_width(ch) {
  if (pyCharIsZeroWidthCategory(ch)) {
    return 0;
  }
  if (pyCharIsWide(ch)) {
    return 2;
  }
  return 1;
}

// Measure terminal display columns, ignoring ANSI escapes and combining marks.
export function display_width(text) {
  let total = 0;
  for (const ch of _ANSI_ESCAPE_RE.sub('', text)) total += _char_display_width(ch);
  return total;
}

// Pad string with spaces to terminal display width, ignoring ANSI escapes.
export function ansi_ljust(s, width) {
  const pad = width - display_width(s);
  return s + ' '.repeat(Math.max(0, pad));
}

// Create a Unicode section separator: ├─── NAME ───...┤
export function section_header(name, width) {
  const label = `─── ${name} `;
  const fill = '─'.repeat(Math.max(0, width - display_width(label) - 1));
  return `├${label}${fill}┤`;
}

// Split a long word into display-width-bounded chunks without breaking combining marks.
export function _split_word_to_width(word, max_width) {
  if (max_width <= 0) {
    return [word];
  }
  const chunks = [];
  let chunk = [];
  let chunk_width = 0;
  for (const ch of word) {
    const ch_width = _char_display_width(ch);
    if (chunk.length > 0 && chunk_width + ch_width > max_width) {
      chunks.push(chunk.join(''));
      chunk = [ch];
      chunk_width = ch_width;
    } else {
      chunk.push(ch);
      chunk_width += ch_width;
    }
  }
  if (chunk.length > 0) {
    chunks.push(chunk.join(''));
  }
  return chunks;
}

// True when at least one design dial was set.
const _anyDial = (dials) => ['variance', 'motion', 'density'].some((k) => !_isNone(_get(dials, k)));

// Format design system as Unicode box with ANSI color swatches.
export function format_ascii_box(design_system) {
  const project = _get(design_system, 'project_name', 'PROJECT');
  const pattern = _get(design_system, 'pattern', {});
  const style = _get(design_system, 'style', {});
  const colors = _get(design_system, 'colors', {});
  const typography = _get(design_system, 'typography', {});
  const effects = _get(design_system, 'key_effects', '');
  const anti_patterns = _get(design_system, 'anti_patterns', '');
  const dials = _get(design_system, 'dials', {});
  const motion_snippet = _get(design_system, 'motion_snippet', {});
  const S = pyStr;

  // Build output lines
  const lines = [];

  // Wrap long text into multiple lines, splitting tokens wider than a line by display width.
  function wrap_text(text, prefix, width) {
    if (!pyTruthy(text)) {
      return [];
    }
    const prefix_width = display_width(prefix);
    const room = width - 2 - prefix_width;
    const words = [];
    for (const word of pySplit(text)) {
      if (room > 0 && display_width(word) > room) {
        words.push(..._split_word_to_width(word, room));
      } else {
        words.push(word);
      }
    }
    const out = [];
    let current_line = prefix;
    let current_width = prefix_width;
    for (const word of words) {
      const word_width = display_width(word);
      const sep = current_line !== prefix ? ' ' : '';
      const sep_width = sep ? 1 : 0;
      if (current_width + sep_width + word_width <= width - 2) {
        current_line += sep + word;
        current_width += sep_width + word_width;
      } else {
        if (current_line !== prefix) {
          out.push(current_line);
        }
        current_line = prefix + word;
        current_width = prefix_width + word_width;
      }
    }
    if (current_line !== prefix) {
      out.push(current_line);
    }
    return out;
  }

  function add_wrapped(text, prefix = '│     ') {
    for (const line of wrap_text(text, prefix, BOX_WIDTH)) {
      lines.push(ansi_ljust(line, BOX_WIDTH) + '│');
    }
  }

  // Build sections from pattern
  let sections = _get(pattern, 'sections', '').split(' > ');
  sections = sections.filter((s) => pyStrip(s)).map((s) => pyStrip(s));

  const w = BOX_WIDTH - 1;

  // Header with double-line box
  lines.push('╔' + '═'.repeat(w) + '╗');
  lines.push(ansi_ljust(`║  TARGET: ${S(project)} - RECOMMENDED DESIGN SYSTEM`, BOX_WIDTH) + '║');
  lines.push('╚' + '═'.repeat(w) + '╝');
  lines.push('┌' + '─'.repeat(w) + '┐');

  // Design Dials section (only if at least one dial was set)
  if (_anyDial(dials)) {
    lines.push(section_header('DESIGN DIALS', BOX_WIDTH));
    if (!_isNone(_get(dials, 'variance'))) {
      lines.push(ansi_ljust(`│  Variance: ${S(dials.variance)}/10 — ${S(dials.variance_label)}`, BOX_WIDTH) + '│');
    }
    if (!_isNone(_get(dials, 'motion'))) {
      lines.push(ansi_ljust(`│  Motion:   ${S(dials.motion)}/10 — ${S(dials.motion_label)}`, BOX_WIDTH) + '│');
    }
    if (!_isNone(_get(dials, 'density'))) {
      lines.push(ansi_ljust(`│  Density:  ${S(dials.density)}/10 — ${S(dials.density_label)}`, BOX_WIDTH) + '│');
    }
    for (const conflict of _or(_get(design_system, 'dial_conflicts'), [])) {
      add_wrapped(`Dial Note: ${S(conflict)}`, '│  ');
    }
  }

  // Pattern section
  lines.push(section_header('PATTERN', BOX_WIDTH));
  add_wrapped(`Name: ${S(_get(pattern, 'name', ''))}`, '│  ');
  if (pyTruthy(_get(pattern, 'conversion'))) {
    add_wrapped(`Conversion: ${S(_get(pattern, 'conversion', ''))}`);
  }
  if (pyTruthy(_get(pattern, 'cta_placement'))) {
    add_wrapped(`CTA: ${S(_get(pattern, 'cta_placement', ''))}`);
  }
  lines.push(ansi_ljust('│     Sections:', BOX_WIDTH) + '│');
  sections.forEach((section, index) => {
    add_wrapped(`${index + 1}. ${section}`, '│       ');
  });

  // Style section
  lines.push(section_header('STYLE', BOX_WIDTH));
  add_wrapped(`Name: ${S(_get(style, 'name', ''))}`, '│  ');
  const [light, dark] = _mode_support_labels(style, anti_patterns);
  if (pyTruthy(light) || pyTruthy(dark)) {
    add_wrapped(`Mode Support: Light ${S(light)} | Dark ${S(dark)}`);
  }
  if (pyTruthy(_get(style, 'keywords'))) {
    add_wrapped(`Keywords: ${S(_get(style, 'keywords', ''))}`);
  }
  if (pyTruthy(_get(style, 'best_for'))) {
    add_wrapped(`Best For: ${S(_get(style, 'best_for', ''))}`);
  }
  if (pyTruthy(_get(style, 'performance')) || pyTruthy(_get(style, 'accessibility'))) {
    add_wrapped(`Performance: ${S(_get(style, 'performance', ''))} | Accessibility: ${S(_get(style, 'accessibility', ''))}`);
  }

  // Colors section (extended palette with ANSI swatches)
  lines.push(section_header('COLORS', BOX_WIDTH));
  for (const [label, key, css_var] of SEMANTIC_COLOR_ENTRIES) {
    const hex_val = _get(colors, key, '');
    if (!pyTruthy(hex_val)) {
      continue;
    }
    const swatch = hex_to_ansi(hex_val);
    // f"{label + ':':18s} {hex_val:10s}": left-aligned, padded in code points.
    const content = `│     ${swatch}${pyLjust(label + ':', 18)} ${pyLjust(hex_val, 10)} (${css_var})`;
    lines.push(ansi_ljust(content, BOX_WIDTH) + '│');
  }
  if (pyTruthy(_get(colors, 'notes'))) {
    add_wrapped(`Notes: ${S(_get(colors, 'notes', ''))}`);
  }

  // Typography section
  lines.push(section_header('TYPOGRAPHY', BOX_WIDTH));
  add_wrapped(`${S(_get(typography, 'heading', ''))} / ${S(_get(typography, 'body', ''))}`, '│  ');
  if (pyTruthy(_get(typography, 'mood'))) {
    add_wrapped(`Mood: ${S(_get(typography, 'mood', ''))}`);
  }
  if (pyTruthy(_get(typography, 'best_for'))) {
    add_wrapped(`Best For: ${S(_get(typography, 'best_for', ''))}`);
  }
  if (pyTruthy(_get(typography, 'google_fonts_url'))) {
    add_wrapped(`Google Fonts: ${S(_get(typography, 'google_fonts_url', ''))}`);
  }
  if (pyTruthy(_get(typography, 'css_import'))) {
    lines.push(ansi_ljust(`│     CSS Import: ${pySlice(_get(typography, 'css_import', ''), 0, 67)}...`, BOX_WIDTH) + '│');
  }

  // Key Effects section
  if (pyTruthy(effects)) {
    lines.push(section_header('KEY EFFECTS', BOX_WIDTH));
    add_wrapped(effects);
  }

  // Motion section (GSAP skeleton, only if --motion dial was set)
  if (pyTruthy(motion_snippet)) {
    lines.push(section_header('MOTION', BOX_WIDTH));
    add_wrapped(`${S(_get(motion_snippet, 'Category', ''))} (${S(_get(motion_snippet, 'Intensity Tier', ''))})`, '│  ');
    add_wrapped(`Trigger: ${S(_get(motion_snippet, 'Trigger', ''))} | Duration: ${S(_get(motion_snippet, 'Duration', ''))} | Easing: ${S(_get(motion_snippet, 'Easing', ''))}`);
    add_wrapped(`GSAP: ${S(_get(motion_snippet, 'GSAP Snippet', ''))}`);
    if (pyTruthy(_get(motion_snippet, 'Framework Notes'))) {
      add_wrapped(`Framework: ${S(_get(motion_snippet, 'Framework Notes', ''))}`);
    }
  }

  // Anti-patterns section
  if (pyTruthy(anti_patterns)) {
    lines.push(section_header('AVOID', BOX_WIDTH));
    add_wrapped(anti_patterns);
  }

  // Pre-Delivery Checklist section
  lines.push(section_header('PRE-DELIVERY CHECKLIST', BOX_WIDTH));
  const checklist_items = [
    '[ ] No emojis as icons (use SVG: Heroicons/Lucide)',
    '[ ] cursor-pointer on all clickable elements',
    '[ ] Hover states with smooth transitions (150-300ms)',
    '[ ] Light mode: text contrast 4.5:1 minimum',
    '[ ] Focus states visible for keyboard nav',
    '[ ] prefers-reduced-motion respected',
    '[ ] Responsive: 375px, 768px, 1024px, 1440px',
  ];
  for (const item of checklist_items) {
    lines.push(ansi_ljust(`│     ${item}`, BOX_WIDTH) + '│');
  }

  lines.push('└' + '─'.repeat(w) + '┘');

  return lines.join('\n');
}

// Format design system as markdown.
export function format_markdown(design_system) {
  const project = _get(design_system, 'project_name', 'PROJECT');
  const pattern = _get(design_system, 'pattern', {});
  const style = _get(design_system, 'style', {});
  const colors = _get(design_system, 'colors', {});
  const typography = _get(design_system, 'typography', {});
  const effects = _get(design_system, 'key_effects', '');
  const anti_patterns = _get(design_system, 'anti_patterns', '');
  const dials = _get(design_system, 'dials', {});
  const motion_snippet = _get(design_system, 'motion_snippet', {});
  const S = pyStr;

  const lines = [];
  lines.push(`## Design System: ${S(project)}`);
  lines.push('');

  // Design Dials section (only if at least one dial was set)
  if (_anyDial(dials)) {
    lines.push('### Design Dials');
    if (!_isNone(_get(dials, 'variance'))) {
      lines.push(`- **Variance:** ${S(dials.variance)}/10 — ${S(dials.variance_label)}`);
    }
    if (!_isNone(_get(dials, 'motion'))) {
      lines.push(`- **Motion:** ${S(dials.motion)}/10 — ${S(dials.motion_label)}`);
    }
    if (!_isNone(_get(dials, 'density'))) {
      lines.push(`- **Density:** ${S(dials.density)}/10 — ${S(dials.density_label)}`);
    }
    for (const conflict of _or(_get(design_system, 'dial_conflicts'), [])) {
      lines.push(`- **Dial Note:** ${S(conflict)}`);
    }
    lines.push('');
  }

  // Pattern section
  lines.push('### Pattern');
  lines.push(`- **Name:** ${S(_get(pattern, 'name', ''))}`);
  if (pyTruthy(_get(pattern, 'conversion'))) {
    lines.push(`- **Conversion Focus:** ${S(_get(pattern, 'conversion', ''))}`);
  }
  if (pyTruthy(_get(pattern, 'cta_placement'))) {
    lines.push(`- **CTA Placement:** ${S(_get(pattern, 'cta_placement', ''))}`);
  }
  if (pyTruthy(_get(pattern, 'color_strategy'))) {
    lines.push(`- **Color Strategy:** ${S(_get(pattern, 'color_strategy', ''))}`);
  }
  lines.push(`- **Sections:** ${S(_get(pattern, 'sections', ''))}`);
  lines.push('');

  // Style section
  lines.push('### Style');
  lines.push(`- **Name:** ${S(_get(style, 'name', ''))}`);
  const [light, dark] = _mode_support_labels(style, anti_patterns);
  if (pyTruthy(light) || pyTruthy(dark)) {
    lines.push(`- **Mode Support:** Light ${S(light)} | Dark ${S(dark)}`);
  }
  if (pyTruthy(_get(style, 'keywords'))) {
    lines.push(`- **Keywords:** ${S(_get(style, 'keywords', ''))}`);
  }
  if (pyTruthy(_get(style, 'best_for'))) {
    lines.push(`- **Best For:** ${S(_get(style, 'best_for', ''))}`);
  }
  if (pyTruthy(_get(style, 'performance')) || pyTruthy(_get(style, 'accessibility'))) {
    lines.push(`- **Performance:** ${S(_get(style, 'performance', ''))} | **Accessibility:** ${S(_get(style, 'accessibility', ''))}`);
  }
  lines.push('');

  // Colors section (extended palette)
  lines.push('### Colors');
  lines.push('| Role | Hex | CSS Variable |');
  lines.push('|------|-----|--------------|');
  for (const [label, key, css_var] of SEMANTIC_COLOR_ENTRIES) {
    const hex_val = _get(colors, key, '');
    if (pyTruthy(hex_val)) {
      lines.push(`| ${label} | \`${S(hex_val)}\` | \`${css_var}\` |`);
    }
  }
  if (pyTruthy(_get(colors, 'notes'))) {
    lines.push(`\n*Notes: ${S(_get(colors, 'notes', ''))}*`);
  }
  lines.push('');

  // Typography section
  lines.push('### Typography');
  lines.push(`- **Heading:** ${S(_get(typography, 'heading', ''))}`);
  lines.push(`- **Body:** ${S(_get(typography, 'body', ''))}`);
  if (pyTruthy(_get(typography, 'mood'))) {
    lines.push(`- **Mood:** ${S(_get(typography, 'mood', ''))}`);
  }
  if (pyTruthy(_get(typography, 'best_for'))) {
    lines.push(`- **Best For:** ${S(_get(typography, 'best_for', ''))}`);
  }
  if (pyTruthy(_get(typography, 'google_fonts_url'))) {
    lines.push(`- **Google Fonts:** ${S(_get(typography, 'google_fonts_url', ''))}`);
  }
  if (pyTruthy(_get(typography, 'css_import'))) {
    lines.push('- **CSS Import:**');
    lines.push('```css');
    lines.push(`${S(_get(typography, 'css_import', ''))}`);
    lines.push('```');
  }
  lines.push('');

  // Key Effects section
  if (pyTruthy(effects)) {
    lines.push('### Key Effects');
    lines.push(`${S(effects)}`);
    lines.push('');
  }

  // Motion section (GSAP skeleton, only if --motion dial was set)
  if (pyTruthy(motion_snippet)) {
    lines.push('### Motion');
    lines.push(`**${S(_get(motion_snippet, 'Category', ''))}** (${S(_get(motion_snippet, 'Intensity Tier', ''))}) — Trigger: ${S(_get(motion_snippet, 'Trigger', ''))} | Duration: ${S(_get(motion_snippet, 'Duration', ''))} | Easing: \`${S(_get(motion_snippet, 'Easing', ''))}\``);
    lines.push('```js');
    lines.push(_get(motion_snippet, 'GSAP Snippet', ''));
    lines.push('```');
    if (pyTruthy(_get(motion_snippet, 'Framework Notes'))) {
      lines.push(`*Framework notes: ${S(_get(motion_snippet, 'Framework Notes', ''))}*`);
    }
    const motion_do = _get(motion_snippet, 'Do', '');
    const motion_dont = _get(motion_snippet, "Don't", '');
    if (pyTruthy(motion_do)) {
      lines.push(`- ✅ ${S(motion_do)}`);
    }
    if (pyTruthy(motion_dont)) {
      lines.push(`- ❌ ${S(motion_dont)}`);
    }
    lines.push('');
  }

  // Anti-patterns section
  if (pyTruthy(anti_patterns)) {
    lines.push('### Avoid (Anti-patterns)');
    const newline_bullet = '\n- ';
    lines.push(`- ${anti_patterns.replaceAll(' + ', newline_bullet)}`);
    lines.push('');
  }

  // Pre-Delivery Checklist section
  lines.push('### Pre-Delivery Checklist');
  lines.push('- [ ] No emojis as icons (use SVG: Heroicons/Lucide)');
  lines.push('- [ ] cursor-pointer on all clickable elements');
  lines.push('- [ ] Hover states with smooth transitions (150-300ms)');
  lines.push('- [ ] Light mode: text contrast 4.5:1 minimum');
  lines.push('- [ ] Focus states visible for keyboard nav');
  lines.push('- [ ] prefers-reduced-motion respected');
  lines.push('- [ ] Responsive: 375px, 768px, 1024px, 1440px');
  lines.push('');

  return lines.join('\n');
}

// ============ DESIGN TOKENS (DTCG / CSS) ============
// Token names follow SEMANTIC_COLOR_ENTRIES CSS variables so --tokens css
// and cli/assets/skills/design-system/scripts/generate-tokens.cjs agree:
// semantic.color.primary -> --color-primary.
export const TOKEN_SCHEMA = 'https://design-tokens.org/schema.json';
export const _HEX6 = pyRe('^#[0-9A-Fa-f]{6}$');
export const _TW_FONT_PAIR = pyRe("\\['([^']+)',\\s*'([^']+)'\\]");

// CSS font-family stack using the pairing's Tailwind Config fallback when present.
export function _css_font_family(font_name, tailwind_config = '') {
  const name = pyStrip(_or(font_name, ''));
  if (!name) {
    return '';
  }
  let generic = 'sans-serif';
  for (const [listed_name, fallback] of _TW_FONT_PAIR.findall(_or(tailwind_config, ''))) {
    if (listed_name === name && fallback) {
      generic = fallback;
      break;
    }
  }
  const quoted = (name.includes(' ') || name.includes(',')) ? `"${name}"` : name;
  return `${quoted}, ${generic}`;
}

// Yield [kebab-name, hex] for 6-digit palette roles the design system actually has.
export function* _token_color_entries(colors) {
  for (const [_label, key, _css_var] of SEMANTIC_COLOR_ENTRIES) {
    const hex_val = _get(_or(colors, {}), key, '');
    if (!pyTruthy(hex_val)) {
      continue;
    }
    const value = pyStrip(pyStr(hex_val));
    if (_HEX6.match(value)) {
      yield [key.replaceAll('_', '-'), value];
    }
  }
}

// Resolve DTCG `{group.token}` references the same way generate-tokens.cjs does.
export function _resolve_token_reference(value, tokens) {
  if (typeof value !== 'string' || !value.startsWith('{') || !value.endsWith('}')) {
    return value;
  }
  let node = tokens;
  for (const key of value.slice(1, -1).split('.')) {
    if (!_isDict(node)) {
      return value;
    }
    node = _get(node, key);
  }
  if (_isDict(node) && _has(node, '$value')) {
    return _resolve_token_reference(_get(node, '$value'), tokens);
  }
  return _isNone(node) ? value : node;
}

// Flatten a DTCG group into CSS custom properties (generate-tokens.cjs flattenTokens).
// result is an insertion-ordered Map from CSS variable to value.
export function _flatten_tokens(obj, tokens, prefix = null, result = null) {
  prefix = pyTruthy(prefix) ? prefix : [];
  result = result === null ? new Map() : result;
  if (!_isDict(obj)) {
    return result;
  }
  for (const [key, value] of _items(obj)) {
    if (!_isDict(value)) {
      continue;
    }
    const current = [...prefix, key];
    if (_has(value, '$value')) {
      const css_var = '--' + current.join('-').replaceAll('.', '-');
      result.set(css_var, _resolve_token_reference(_get(value, '$value'), tokens));
    } else {
      _flatten_tokens(value, tokens, current, result);
    }
  }
  return result;
}

export function _root_block(mapping) {
  const body = _items(mapping).map(([name, value]) => `  ${pyStr(name)}: ${pyStr(value)};`).join('\n');
  return `:root {\n${body}\n}`;
}

// W3C DTCG document for a generated design system. Invents nothing beyond CSS generic fallbacks.
export function build_design_tokens(design_system) {
  const colors = _or(_get(design_system, 'colors'), {});
  const typography = _or(_get(design_system, 'typography'), {});
  const mode = _or(_get(design_system, 'color_mode'), 'light');
  const derivation = _get(_or(_get(design_system, 'source_derivations'), {}), 'color_mode');
  const project = _or(_get(design_system, 'project_name'), 'PROJECT');
  let description = `Design tokens for ${pyStr(project)} (${pyStr(mode)} mode).`;
  if (derivation === 'derived-dark') {
    description += ' Surface colors were derived for dark mode from the product palette.';
  }

  const color_group = {};
  const semantic_color = {};
  for (const [name, hex_val] of _token_color_entries(colors)) {
    color_group[name] = { $value: hex_val, $type: 'color' };
    semantic_color[name] = { $value: `{color.${name}}`, $type: 'color' };
  }

  const tailwind_config = _get(typography, 'tailwind_config', '');
  const font_group = {};
  const semantic_font = {};
  for (const role of ['heading', 'body']) {
    const stack = _css_font_family(_get(typography, role, ''), tailwind_config);
    if (!stack) {
      continue;
    }
    font_group[role] = { $value: stack, $type: 'fontFamily' };
    semantic_font[role] = { $value: `{font.${role}}`, $type: 'fontFamily' };
  }

  const tokens = {
    $schema: TOKEN_SCHEMA,
    $description: description,
    color: color_group,
    font: font_group,
    semantic: {},
  };
  if (pyTruthy(semantic_color)) {
    tokens.semantic.color = semantic_color;
  }
  if (pyTruthy(semantic_font)) {
    tokens.semantic.font = semantic_font;
  }

  const spacing_scale = _get(design_system, 'spacing_scale');
  if (pyTruthy(spacing_scale)) {
    const space_group = {};
    const semantic_space = {};
    for (const [token, px_value] of _items(spacing_scale)) {
      if (!pyTruthy(px_value)) {
        continue;
      }
      space_group[token] = { $value: px_value, $type: 'dimension' };
      semantic_space[token] = { $value: `{space.${token}}`, $type: 'dimension' };
    }
    if (pyTruthy(space_group)) {
      tokens.space = space_group;
      tokens.semantic.space = semantic_space;
    }
  }

  return tokens;
}

// Pretty-print a DTCG document as JSON.
export function format_tokens_dtcg(tokens) {
  return pyJsonDumps(tokens, { indent: 2, ensureAscii: false }) + '\n';
}

// CSS custom properties matching generate-tokens.cjs generateCSS().
export function format_tokens_css(tokens) {
  const primitive = _flatten_tokens(_or(_get(tokens, 'primitive'), {}), tokens, ['primitive']);
  const semantic = _flatten_tokens(_or(_get(tokens, 'semantic'), {}), tokens, []);
  const component = _flatten_tokens(_or(_get(tokens, 'component'), {}), tokens, []);
  const dark_semantic = _flatten_tokens(
    _or(_get(_or(_get(tokens, 'dark'), {}), 'semantic'), {}), tokens, [],
  );
  let css = (
    '/* Design Tokens - Auto-generated */\n'
    + '/* Do not edit directly - modify tokens.json instead */\n'
    + '\n'
    + '/* === PRIMITIVES === */\n'
    + `${_root_block(primitive)}\n`
    + '\n'
    + '/* === SEMANTIC === */\n'
    + `${_root_block(semantic)}\n`
    + '\n'
    + '/* === COMPONENTS === */\n'
    + `${_root_block(component)}\n`
  );
  if (pyTruthy(dark_semantic)) {
    const dark_body = _items(dark_semantic).map(
      ([name, value]) => `  ${pyStr(name)}: ${pyStr(value)};`,
    ).join('\n');
    css += `\n/* === DARK MODE === */\n.dark {\n${dark_body}\n}\n`;
  }
  return css;
}

// ============ MAIN ENTRY POINT ============
/*
Main entry point for design system generation.

Parameters are positional, in the Python order (Python callers pass most of them by keyword):
    query: Search query (e.g., "SaaS dashboard", "e-commerce luxury")
    project_name: Optional project name for output header
    output_format: "ascii" (default) or "markdown"
    persist: If True, save design system to design-system/ folder
    page: Optional page name for page-specific override file
    output_dir: Optional output directory (defaults to current working directory)
    variance: Optional 1-10 DESIGN_VARIANCE dial (1=centered/minimal, 10=bold/asymmetric)
    motion: Optional 1-10 MOTION_INTENSITY dial, pulls a matching GSAP snippet from motion.csv
    density: Optional 1-10 VISUAL_DENSITY dial, overrides the spacing scale (1=spacious, 10=dense)
    force: If True, overwrite an existing MASTER.md; otherwise persistence
           is skipped (with a status message) when one already exists
    preview: If True, write a self-contained preview.html of this system
    token_format: Optional "dtcg" or "css". When set, "text" is the token
           document and persist writes tokens.json (and tokens.css for css)
           next to MASTER.md. Tokens are master-level only; --page does not
           emit page-specific token files.
    lang: Optional preview language tag (for example, "ar", "he" or "zh-Hant")
    direction: Optional preview text direction ("ltr" or "rtl")
    ui_direction: Optional preview UI chrome direction ("ltr" or "rtl"),
           independent of mixed-script project titles

Returns:
    dict with keys: "text" (formatted design system or token string),
    "design_system" (raw dict, useful for --json callers), "tokens"
    (DTCG dict when token_format is set), "persistence" (result of
    persist_design_system(), or None if persist=False), and "preview"
    (result of write_preview_html(), or None if preview=False)
*/
export function generate_design_system(query, project_name = null, output_format = 'ascii',
  persist = false, page = null, output_dir = null,
  variance = null, motion = null, density = null,
  force = false, preview = false,
  token_format = null, lang = null,
  direction = null, ui_direction = null) {
  const generator = new DesignSystemGenerator();
  const design_system = generator.generate(
    query, project_name, variance, motion, density,
    lang, direction, ui_direction,
  );

  const tokens = pyTruthy(token_format) ? build_design_tokens(design_system) : null;

  let persistence_result = null;
  if (pyTruthy(persist)) {
    persistence_result = persist_design_system(
      design_system, page, output_dir, query, force,
      token_format, tokens,
    );
  }

  let preview_result = null;
  if (pyTruthy(preview)) {
    // Python imports preview lazily ("from preview import write_preview_html"); a synchronous
    // require() of the ES module keeps generate_design_system synchronous and avoids a load-time cycle.
    const { write_preview_html } = createRequire(import.meta.url)('./preview.mjs');
    preview_result = write_preview_html(
      design_system, persist, output_dir, force,
    );
  }

  let text;
  if (token_format === 'css') {
    text = format_tokens_css(tokens);
  } else if (token_format === 'dtcg') {
    text = format_tokens_dtcg(tokens);
  } else if (output_format === 'markdown') {
    text = format_markdown(design_system);
  } else {
    text = format_ascii_box(design_system);
  }

  return {
    text,
    design_system,
    persistence: persistence_result,
    preview: preview_result,
    tokens,
  };
}

// ============ PERSISTENCE FUNCTIONS ============
// Slugify a name into a single safe path segment.
//
// Only [a-z0-9_-] survives; every other character (including '/', '\\' and
// '.') collapses into '-'. This makes path traversal via project/page names
// (e.g. "../../etc") impossible — the slug can never leave its parent dir.
export function safe_slug(name, fallback = 'default') {
  const slug = pyStrip(pyRe('[^a-z0-9_-]+').sub('-', pyLower(pyStr(name))), '-');
  return _or(slug, fallback);
}

// Characters tempfile uses for its random names.
const _TEMP_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789_';

// Write fully to a temp file, then publish atomically.
// path is a path string. Without force, an existing destination makes fs.linkSync throw an
// error with code "EEXIST" (Python's FileExistsError); callers catch that code.
export function _write_persisted_file(path, content, force) {
  let temp_name = null;
  try {
    // tempfile.NamedTemporaryFile(dir=path.parent, prefix=f".{path.name}.", suffix=".tmp"):
    // created exclusively with mode 0600, retried on a name clash.
    const dir = pyPathParent(path);
    let fd = null;
    for (let attempt = 0; attempt < 10000; attempt += 1) {
      let random = '';
      for (let i = 0; i < 8; i += 1) random += _TEMP_CHARS[randomInt(_TEMP_CHARS.length)];
      const candidate = pyPath(dir, `.${pyPathName(path)}.${random}.tmp`);
      try {
        fd = openSync(candidate, 'wx', 0o600);
        temp_name = candidate;
        break;
      } catch (error) {
        if (error.code === 'EEXIST') continue;
        throw error;
      }
    }
    if (fd === null) {
      const error = new Error('No usable temporary file name found');
      error.code = 'EEXIST';
      throw error;
    }
    try {
      const data = Buffer.from(content, 'utf8');
      let offset = 0;
      while (offset < data.length) offset += writeSync(fd, data, offset, data.length - offset);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    if (force) {
      renameSync(temp_name, path);
      temp_name = null;
    } else {
      // A same-filesystem hard link atomically publishes only if the
      // destination is absent. Losing writers get FileExistsError (EEXIST).
      linkSync(temp_name, path);
    }
  } finally {
    if (temp_name && existsSync(temp_name)) {
      unlinkSync(temp_name);
    }
  }
}

// Python's FileExistsError, as Node reports it.
const _isFileExists = (error) => error !== null && typeof error === 'object' && error.code === 'EEXIST';

/*
Persist design system to design-system/<project>/ folder using Master + Overrides pattern.

Args:
    design_system: The generated design system dictionary
    page: Optional page name for page-specific override file
    output_dir: Optional output directory (defaults to current working directory)
    page_query: Optional query string for intelligent page override generation
    force: If True, overwrite an existing MASTER.md. If False (default) and
           MASTER.md already exists, persistence is skipped so prior design
           decisions aren't silently discarded.
    token_format: Optional "dtcg" or "css". When set, also write tokens.json
           next to MASTER.md (and tokens.css when css). Token files are
           master-level only; --page does not emit page-specific tokens.
    tokens: Optional pre-built DTCG dict; built from design_system when omitted.

Returns:
    dict with created file paths and status. status is "skipped_exists" if
    no files were written because they already existed and force was not set.
*/
export function persist_design_system(design_system, page = null, output_dir = null,
  page_query = null, force = false,
  token_format = null, tokens = null) {
  const base_dir = pyTruthy(output_dir) ? pyPath(output_dir) : process.cwd();

  // Use project name for project-specific folder. Coalesce falsy values
  // (missing key, explicit None, or "") so the .lower() below can't crash.
  const project_name = _or(_get(design_system, 'project_name'), 'default');
  const project_slug = safe_slug(project_name);

  const design_system_dir = pyPath(base_dir, 'design-system', project_slug);
  const pages_dir = pyPath(design_system_dir, 'pages');

  const master_file = pyPath(design_system_dir, 'MASTER.md');

  const created_files = [];

  // Create directories
  mkdirSync(design_system_dir, { recursive: true });
  mkdirSync(pages_dir, { recursive: true });

  // Exclusive creation makes the default no-overwrite contract safe when
  // multiple agents persist the same project concurrently.
  const master_content = format_master_md(design_system, token_format);
  try {
    _write_persisted_file(master_file, master_content, force);
    created_files.push(master_file);
  } catch (error) {
    if (!_isFileExists(error)) throw error;
  }

  if (pyTruthy(token_format)) {
    const token_doc = !_isNone(tokens) ? tokens : build_design_tokens(design_system);
    const json_path = pyPath(design_system_dir, 'tokens.json');
    try {
      _write_persisted_file(json_path, format_tokens_dtcg(token_doc), force);
      created_files.push(json_path);
    } catch (error) {
      if (!_isFileExists(error)) throw error;
    }
    if (token_format === 'css') {
      const css_path = pyPath(design_system_dir, 'tokens.css');
      try {
        _write_persisted_file(css_path, format_tokens_css(token_doc), force);
        created_files.push(css_path);
      } catch (error) {
        if (!_isFileExists(error)) throw error;
      }
    }
  }

  // If page is specified, create page override file with intelligent content
  if (pyTruthy(page)) {
    const page_file = pyPath(pages_dir, `${safe_slug(page, 'page')}.md`);
    const page_content = format_page_override_md(design_system, page, page_query);
    try {
      _write_persisted_file(page_file, page_content, force);
      created_files.push(page_file);
    } catch (error) {
      if (!_isFileExists(error)) throw error;
    }
  }

  if (created_files.length === 0) {
    const existing = existsSync(master_file) ? master_file : design_system_dir;
    return {
      status: 'skipped_exists',
      design_system_dir,
      master_file,
      created_files: [],
      message: (
        `${existing} already exists and was not modified. `
        + 'Read it first to check for prior design decisions, then '
        + 're-run with force=True / --force to overwrite.'
      ),
    };
  }

  return {
    status: 'success',
    design_system_dir,
    master_file,
    created_files,
  };
}

// format(x, "g") for a float: 6 significant digits, half-even on the exact binary value,
// trailing zeros removed, exponent form below 1e-4 and from 1e6.
export function _formatG(x, precision = 6) {
  x = Number(x);
  if (Number.isNaN(x)) return 'nan';
  if (!Number.isFinite(x)) return x > 0 ? 'inf' : '-inf';
  const sign = (x < 0 || Object.is(x, -0)) ? '-' : '';
  if (x === 0) return `${sign}0`;
  const exact = pyFixed(Math.abs(x), 1100);
  const [intPart, fracPart] = exact.split('.');
  const all = intPart + fracPart;
  let first = 0;
  while (all[first] === '0') first += 1;
  let exp = intPart.length - 1 - first;
  let sig = BigInt(all.slice(first, first + precision).padEnd(precision, '0'));
  const rest = all.slice(first + precision);
  if (rest.length > 0) {
    const head = rest[0];
    const tailNonZero = /[1-9]/.test(rest.slice(1));
    if (head > '5' || (head === '5' && (tailNonZero || sig % 2n === 1n))) sig += 1n;
  }
  if (sig === 10n ** BigInt(precision)) {
    sig = 10n ** BigInt(precision - 1);
    exp += 1;
  }
  const digits = sig.toString();
  if (exp >= -4 && exp < precision) {
    let text;
    if (exp + 1 <= 0) text = `0.${'0'.repeat(-(exp + 1))}${digits}`;
    else if (exp + 1 >= digits.length) text = digits + '0'.repeat(exp + 1 - digits.length);
    else text = `${digits.slice(0, exp + 1)}.${digits.slice(exp + 1)}`;
    if (text.includes('.')) text = text.replace(/0+$/, '').replace(/\.$/, '');
    return sign + text;
  }
  let mantissa = digits.length > 1 ? `${digits[0]}.${digits.slice(1)}` : digits;
  if (mantissa.includes('.')) mantissa = mantissa.replace(/0+$/, '').replace(/\.$/, '');
  return `${sign}${mantissa}e${exp < 0 ? '-' : '+'}${String(Math.abs(exp)).padStart(2, '0')}`;
}

// Format design system as MASTER.md with hierarchical override logic.
export function format_master_md(design_system, token_format = null) {
  const project = _get(design_system, 'project_name', 'PROJECT');
  const pattern = _get(design_system, 'pattern', {});
  const style = _get(design_system, 'style', {});
  const colors = _get(design_system, 'colors', {});
  const typography = _get(design_system, 'typography', {});
  const effects = _get(design_system, 'key_effects', '');
  const anti_patterns = _get(design_system, 'anti_patterns', '');
  const dials = _get(design_system, 'dials', {});
  const motion_snippet = _get(design_system, 'motion_snippet', {});
  const spacing_scale = _get(design_system, 'spacing_scale');
  const S = pyStr;

  const timestamp = pyNowStamp();

  const lines = [];

  // Logic header
  lines.push('# Design System Master File');
  lines.push('');
  lines.push('> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.');
  lines.push('> If that file exists, its rules **override** this Master file.');
  lines.push('> If not, strictly follow the rules below.');
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push(`**Project:** ${S(project)}`);
  lines.push(`**Generated:** ${timestamp}`);
  lines.push(`**Category:** ${S(_get(design_system, 'category', 'General'))}`);
  if (pyTruthy(token_format)) {
    lines.push('**Token files:** `tokens.json` (W3C Design Tokens Community Group JSON).');
    if (token_format === 'css') {
      lines.push('**CSS variables:** `tokens.css` (`:root` custom properties).');
    }
    lines.push('Token files are master-level only; `--page` overrides do not emit tokens.');
  }
  if (_anyDial(dials)) {
    const dial_parts = [];
    if (!_isNone(_get(dials, 'variance'))) {
      dial_parts.push(`Variance ${S(dials.variance)}/10 (${S(dials.variance_label)})`);
    }
    if (!_isNone(_get(dials, 'motion'))) {
      dial_parts.push(`Motion ${S(dials.motion)}/10 (${S(dials.motion_label)})`);
    }
    if (!_isNone(_get(dials, 'density'))) {
      dial_parts.push(`Density ${S(dials.density)}/10 (${S(dials.density_label)})`);
    }
    lines.push(`**Design Dials:** ${dial_parts.join(' | ')}`);
  }
  lines.push('');
  lines.push('---');
  lines.push('');

  // Global Rules section
  lines.push('## Global Rules');
  lines.push('');

  // Color Palette
  lines.push('### Color Palette');
  lines.push('');
  lines.push('| Role | Hex | CSS Variable |');
  lines.push('|------|-----|--------------|');
  for (const [label, key, css_var] of SEMANTIC_COLOR_ENTRIES) {
    const hex_val = _get(colors, key, '');
    if (pyTruthy(hex_val)) {
      lines.push(`| ${label} | \`${S(hex_val)}\` | \`${css_var}\` |`);
    }
  }
  lines.push('');
  if (pyTruthy(_get(colors, 'notes'))) {
    lines.push(`**Color Notes:** ${S(_get(colors, 'notes', ''))}`);
    lines.push('');
  }

  // Typography
  lines.push('### Typography');
  lines.push('');
  lines.push(`- **Heading Font:** ${S(_get(typography, 'heading', 'Inter'))}`);
  lines.push(`- **Body Font:** ${S(_get(typography, 'body', 'Inter'))}`);
  if (pyTruthy(_get(typography, 'mood'))) {
    lines.push(`- **Mood:** ${S(_get(typography, 'mood', ''))}`);
  }
  if (pyTruthy(_get(typography, 'google_fonts_url'))) {
    lines.push(`- **Google Fonts:** [${S(_get(typography, 'heading', ''))} + ${S(_get(typography, 'body', ''))}](${S(_get(typography, 'google_fonts_url', ''))})`);
  }
  lines.push('');
  if (pyTruthy(_get(typography, 'css_import'))) {
    lines.push('**CSS Import:**');
    lines.push('```css');
    lines.push(_get(typography, 'css_import', ''));
    lines.push('```');
    lines.push('');
  }

  // Spacing Variables (overridden by the VISUAL_DENSITY dial when set)
  const default_spacing = DIAL_TIERS.density[1][2].spacing; // mid-tier = the historical defaults
  const scale = _or(spacing_scale, default_spacing);
  const spacing_usage = {
    xs: 'Tight gaps', sm: 'Icon gaps, inline spacing', md: 'Standard padding',
    lg: 'Section padding', xl: 'Large gaps', '2xl': 'Section margins', '3xl': 'Hero padding',
  };
  lines.push('### Spacing Variables');
  lines.push('');
  if (pyTruthy(spacing_scale)) {
    lines.push(`*Density: ${S(_get(dials, 'density'))}/10 — ${S(_get(dials, 'density_label'))}*`);
    lines.push('');
  }
  lines.push('| Token | Value | Usage |');
  lines.push('|-------|-------|-------|');
  for (const token of ['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl']) {
    const px_value = _get(scale, token);
    // f"{int(px_value.rstrip('px')) / 16:g}rem"
    const rem_value = `${_formatG(pyInt(pyRstrip(px_value, 'px')) / 16)}rem`;
    lines.push(`| \`--space-${token}\` | \`${S(px_value)}\` / \`${rem_value}\` | ${spacing_usage[token]} |`);
  }
  lines.push('');

  // Shadow Depths
  lines.push('### Shadow Depths');
  lines.push('');
  lines.push('| Level | Value | Usage |');
  lines.push('|-------|-------|-------|');
  lines.push('| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.05)` | Subtle lift |');
  lines.push('| `--shadow-md` | `0 4px 6px rgba(0,0,0,0.1)` | Cards, buttons |');
  lines.push('| `--shadow-lg` | `0 10px 15px rgba(0,0,0,0.1)` | Modals, dropdowns |');
  lines.push('| `--shadow-xl` | `0 20px 25px rgba(0,0,0,0.15)` | Hero images, featured cards |');
  lines.push('');

  // Component Specs section
  lines.push('---');
  lines.push('');
  lines.push('## Component Specs');
  lines.push('');

  // Buttons
  lines.push('### Buttons');
  lines.push('');
  lines.push('```css');
  lines.push('/* Primary Button */');
  lines.push('.btn-primary {');
  lines.push(`  background: ${S(_get(colors, 'cta', '#F97316'))};`);
  lines.push(`  color: ${S(_or(_get(colors, 'on_cta'), 'white'))};`);
  lines.push('  padding: 12px 24px;');
  lines.push('  border-radius: 8px;');
  lines.push('  font-weight: 600;');
  lines.push('  transition: all 200ms ease;');
  lines.push('  cursor: pointer;');
  lines.push('}');
  lines.push('');
  lines.push('.btn-primary:hover {');
  lines.push('  opacity: 0.9;');
  lines.push('  transform: translateY(-1px);');
  lines.push('}');
  lines.push('');
  lines.push('/* Secondary Button */');
  lines.push('.btn-secondary {');
  lines.push('  background: transparent;');
  lines.push(`  color: ${S(_button_outline_text_color(colors))};`);
  lines.push(`  border: 2px solid ${S(_get(colors, 'primary', '#2563EB'))};`);
  lines.push('  padding: 12px 24px;');
  lines.push('  border-radius: 8px;');
  lines.push('  font-weight: 600;');
  lines.push('  transition: all 200ms ease;');
  lines.push('  cursor: pointer;');
  lines.push('}');
  lines.push('```');
  lines.push('');

  // Cards
  lines.push('### Cards');
  lines.push('');
  lines.push('```css');
  lines.push('.card {');
  lines.push(`  background: ${S(_get(colors, 'background', '#FFFFFF'))};`);
  lines.push('  border-radius: 12px;');
  lines.push('  padding: 24px;');
  lines.push('  box-shadow: var(--shadow-md);');
  lines.push('  transition: all 200ms ease;');
  lines.push('  cursor: pointer;');
  lines.push('}');
  lines.push('');
  lines.push('.card:hover {');
  lines.push('  box-shadow: var(--shadow-lg);');
  lines.push('  transform: translateY(-2px);');
  lines.push('}');
  lines.push('```');
  lines.push('');

  // Inputs
  lines.push('### Inputs');
  lines.push('');
  lines.push('```css');
  lines.push('.input {');
  lines.push('  padding: 12px 16px;');
  lines.push('  border: 1px solid #E2E8F0;');
  lines.push('  border-radius: 8px;');
  lines.push('  font-size: 16px;');
  lines.push('  transition: border-color 200ms ease;');
  lines.push('}');
  lines.push('');
  lines.push('.input:focus {');
  lines.push(`  border-color: ${S(_get(colors, 'primary', '#2563EB'))};`);
  lines.push('  outline: none;');
  lines.push(`  box-shadow: 0 0 0 3px ${S(_get(colors, 'primary', '#2563EB'))}20;`);
  lines.push('}');
  lines.push('```');
  lines.push('');

  // Modals
  lines.push('### Modals');
  lines.push('');
  lines.push('```css');
  lines.push('.modal-overlay {');
  lines.push('  background: rgba(0, 0, 0, 0.5);');
  lines.push('  backdrop-filter: blur(4px);');
  lines.push('}');
  lines.push('');
  lines.push('.modal {');
  lines.push('  background: white;');
  lines.push('  border-radius: 16px;');
  lines.push('  padding: 32px;');
  lines.push('  box-shadow: var(--shadow-xl);');
  lines.push('  max-width: 500px;');
  lines.push('  width: 90%;');
  lines.push('}');
  lines.push('```');
  lines.push('');

  // Style section
  lines.push('---');
  lines.push('');
  lines.push('## Style Guidelines');
  lines.push('');
  lines.push(`**Style:** ${S(_get(style, 'name', 'Minimalism'))}`);
  lines.push('');
  if (pyTruthy(_get(style, 'keywords'))) {
    lines.push(`**Keywords:** ${S(_get(style, 'keywords', ''))}`);
    lines.push('');
  }
  if (pyTruthy(_get(style, 'best_for'))) {
    lines.push(`**Best For:** ${S(_get(style, 'best_for', ''))}`);
    lines.push('');
  }
  if (pyTruthy(effects)) {
    lines.push(`**Key Effects:** ${S(effects)}`);
    lines.push('');
  }

  // Layout Pattern
  lines.push('### Page Pattern');
  lines.push('');
  lines.push(`**Pattern Name:** ${S(_get(pattern, 'name', ''))}`);
  lines.push('');
  if (pyTruthy(_get(pattern, 'conversion'))) {
    lines.push(`- **Conversion Strategy:** ${S(_get(pattern, 'conversion', ''))}`);
  }
  if (pyTruthy(_get(pattern, 'cta_placement'))) {
    lines.push(`- **CTA Placement:** ${S(_get(pattern, 'cta_placement', ''))}`);
  }
  lines.push(`- **Section Order:** ${S(_get(pattern, 'sections', ''))}`);
  lines.push('');

  // Motion section (GSAP skeleton, only if --motion dial was set)
  if (pyTruthy(motion_snippet)) {
    lines.push('---');
    lines.push('');
    lines.push('## Motion');
    lines.push('');
    lines.push(`**${S(_get(motion_snippet, 'Category', ''))}** (${S(_get(motion_snippet, 'Intensity Tier', ''))}) — Trigger: ${S(_get(motion_snippet, 'Trigger', ''))} | Duration: ${S(_get(motion_snippet, 'Duration', ''))} | Easing: \`${S(_get(motion_snippet, 'Easing', ''))}\``);
    lines.push('');
    lines.push('```js');
    lines.push(_get(motion_snippet, 'GSAP Snippet', ''));
    lines.push('```');
    lines.push('');
    if (pyTruthy(_get(motion_snippet, 'Framework Notes'))) {
      lines.push(`**Framework notes:** ${S(_get(motion_snippet, 'Framework Notes', ''))}`);
      lines.push('');
    }
    const motion_do = _get(motion_snippet, 'Do', '');
    const motion_dont = _get(motion_snippet, "Don't", '');
    if (pyTruthy(motion_do)) {
      lines.push(`- ✅ ${S(motion_do)}`);
    }
    if (pyTruthy(motion_dont)) {
      lines.push(`- ❌ ${S(motion_dont)}`);
    }
    if (pyTruthy(_get(motion_snippet, 'Performance Notes'))) {
      lines.push(`- ⚡ ${S(_get(motion_snippet, 'Performance Notes', ''))}`);
    }
    lines.push('');
  }

  // Anti-Patterns section
  lines.push('---');
  lines.push('');
  lines.push('## Anti-Patterns (Do NOT Use)');
  lines.push('');
  if (pyTruthy(anti_patterns)) {
    const anti_list = anti_patterns.split('+').map((a) => pyStrip(a));
    for (const anti of anti_list) {
      if (anti) {
        lines.push(`- ❌ ${anti}`);
      }
    }
  }
  lines.push('');
  lines.push('### Additional Forbidden Patterns');
  lines.push('');
  lines.push('- ❌ **Emojis as icons** — Use SVG icons (Heroicons, Lucide, Simple Icons)');
  lines.push('- ❌ **Missing cursor:pointer** — All clickable elements must have cursor:pointer');
  lines.push('- ❌ **Layout-shifting hovers** — Avoid scale transforms that shift layout');
  lines.push('- ❌ **Low contrast text** — Maintain 4.5:1 minimum contrast ratio');
  lines.push('- ❌ **Instant state changes** — Always use transitions (150-300ms)');
  lines.push('- ❌ **Invisible focus states** — Focus states must be visible for a11y');
  lines.push('');

  // Pre-Delivery Checklist
  lines.push('---');
  lines.push('');
  lines.push('## Pre-Delivery Checklist');
  lines.push('');
  lines.push('Before delivering any UI code, verify:');
  lines.push('');
  lines.push('- [ ] No emojis used as icons (use SVG instead)');
  lines.push('- [ ] All icons from consistent icon set (Heroicons/Lucide)');
  lines.push('- [ ] `cursor-pointer` on all clickable elements');
  lines.push('- [ ] Hover states with smooth transitions (150-300ms)');
  lines.push('- [ ] Light mode: text contrast 4.5:1 minimum');
  lines.push('- [ ] Focus states visible for keyboard navigation');
  lines.push('- [ ] `prefers-reduced-motion` respected');
  lines.push('- [ ] Responsive: 375px, 768px, 1024px, 1440px');
  lines.push('- [ ] No content hidden behind fixed navbars');
  lines.push('- [ ] No horizontal scroll on mobile');
  lines.push('');

  return lines.join('\n');
}

// Format a page-specific override file with intelligent AI-generated content.
export function format_page_override_md(design_system, page_name, page_query = null) {
  const project = _get(design_system, 'project_name', 'PROJECT');
  const timestamp = pyNowStamp();
  const page_title = pyTitle(page_name.replaceAll('-', ' ').replaceAll('_', ' '));
  const S = pyStr;

  // Detect page type and generate intelligent overrides
  const page_overrides = _generate_intelligent_overrides(page_name, page_query, design_system);

  const lines = [];

  lines.push(`# ${page_title} Page Overrides`);
  lines.push('');
  lines.push(`> **PROJECT:** ${S(project)}`);
  lines.push(`> **Generated:** ${timestamp}`);
  lines.push(`> **Page Type:** ${S(_get(page_overrides, 'page_type', 'General'))}`);
  lines.push('');
  lines.push('> ⚠️ **IMPORTANT:** Rules in this file **override** the Master file (`design-system/MASTER.md`).');
  lines.push('> Only deviations from the Master are documented here. For all other rules, refer to the Master.');
  lines.push('');
  lines.push('---');
  lines.push('');

  // Page-specific rules with actual content
  lines.push('## Page-Specific Rules');
  lines.push('');

  // Layout Overrides
  lines.push('### Layout Overrides');
  lines.push('');
  const layout = _get(page_overrides, 'layout', {});
  if (pyTruthy(layout)) {
    for (const [key, value] of _items(layout)) {
      lines.push(`- **${S(key)}:** ${S(value)}`);
    }
  } else {
    lines.push('- No overrides — use Master layout');
  }
  lines.push('');

  // Spacing Overrides
  lines.push('### Spacing Overrides');
  lines.push('');
  const spacing = _get(page_overrides, 'spacing', {});
  if (pyTruthy(spacing)) {
    for (const [key, value] of _items(spacing)) {
      lines.push(`- **${S(key)}:** ${S(value)}`);
    }
  } else {
    lines.push('- No overrides — use Master spacing');
  }
  lines.push('');

  // Typography Overrides
  lines.push('### Typography Overrides');
  lines.push('');
  const typography = _get(page_overrides, 'typography', {});
  if (pyTruthy(typography)) {
    for (const [key, value] of _items(typography)) {
      lines.push(`- **${S(key)}:** ${S(value)}`);
    }
  } else {
    lines.push('- No overrides — use Master typography');
  }
  lines.push('');

  // Color Overrides
  lines.push('### Color Overrides');
  lines.push('');
  const colors = _get(page_overrides, 'colors', {});
  if (pyTruthy(colors)) {
    for (const [key, value] of _items(colors)) {
      lines.push(`- **${S(key)}:** ${S(value)}`);
    }
  } else {
    lines.push('- No overrides — use Master colors');
  }
  lines.push('');

  // Component Overrides
  lines.push('### Component Overrides');
  lines.push('');
  const components = _get(page_overrides, 'components', []);
  if (pyTruthy(components)) {
    for (const comp of components) {
      lines.push(`- ${S(comp)}`);
    }
  } else {
    lines.push('- No overrides — use Master component specs');
  }
  lines.push('');

  // Page-Specific Components
  lines.push('---');
  lines.push('');
  lines.push('## Page-Specific Components');
  lines.push('');
  const unique_components = _get(page_overrides, 'unique_components', []);
  if (pyTruthy(unique_components)) {
    for (const comp of unique_components) {
      lines.push(`- ${S(comp)}`);
    }
  } else {
    lines.push('- No unique components for this page');
  }
  lines.push('');

  // Recommendations
  lines.push('---');
  lines.push('');
  lines.push('## Recommendations');
  lines.push('');
  const recommendations = _get(page_overrides, 'recommendations', []);
  if (pyTruthy(recommendations)) {
    for (const rec of recommendations) {
      lines.push(`- ${S(rec)}`);
    }
  }
  lines.push('');

  return lines.join('\n');
}

/*
Generate intelligent overrides based on page type using layered search.

Uses the existing search infrastructure to find relevant style, UX, and layout
data instead of hardcoded page types.
*/
export function _generate_intelligent_overrides(page_name, page_query, design_system) {
  const page_lower = pyLower(page_name);
  const query_lower = pyLower(_or(page_query, ''));
  const combined_context = `${page_lower} ${query_lower}`;

  // Search across multiple domains for page-specific guidance
  const style_search = search(combined_context, 'style', 1);
  const ux_search = search(combined_context, 'ux', 3);
  const landing_search = search(combined_context, 'landing', 1);

  // Extract results from search response
  const style_results = _get(style_search, 'results', []);
  const ux_results = _get(ux_search, 'results', []);
  const landing_results = _get(landing_search, 'results', []);

  // Detect page type from search results or context
  const page_type = _detect_page_type(combined_context, style_results);

  // Build overrides from search results
  const layout = {};
  const spacing = {};
  const typography = {};
  const colors = {};
  const components = [];
  const unique_components = [];
  let recommendations = [];

  // Extract style-based overrides
  if (pyTruthy(style_results)) {
    const style = style_results[0];
    const keywords = _get(style, 'Keywords', '');
    const effects = _get(style, 'Effects & Animation', '');

    // Infer layout from style keywords
    if (['data', 'dense', 'dashboard', 'grid'].some((kw) => pyLower(keywords).includes(kw))) {
      layout['Max Width'] = '1400px or full-width';
      layout.Grid = '12-column grid for data flexibility';
      spacing['Content Density'] = 'High — optimize for information display';
    } else if (['minimal', 'simple', 'clean', 'single'].some((kw) => pyLower(keywords).includes(kw))) {
      layout['Max Width'] = '800px (narrow, focused)';
      layout.Layout = 'Single column, centered';
      spacing['Content Density'] = 'Low — focus on clarity';
    } else {
      layout['Max Width'] = '1200px (standard)';
      layout.Layout = 'Full-width sections, centered content';
    }

    if (pyTruthy(effects)) {
      recommendations.push(`Effects: ${pyStr(effects)}`);
    }
  }

  // Extract UX guidelines as recommendations
  for (const ux of ux_results) {
    const category = _get(ux, 'Category', '');
    const do_text = _get(ux, 'Do', '');
    const dont_text = _get(ux, "Don't", '');
    if (pyTruthy(do_text)) {
      recommendations.push(`${pyStr(category)}: ${pyStr(do_text)}`);
    }
    if (pyTruthy(dont_text)) {
      components.push(`Avoid: ${pyStr(dont_text)}`);
    }
  }

  // Extract landing pattern info for section structure
  if (pyTruthy(landing_results)) {
    const landing = landing_results[0];
    const sections = _get(landing, 'Section Order', '');
    const cta_placement = _get(landing, 'Primary CTA Placement', '');
    const color_strategy = _get(landing, 'Color Strategy', '');

    if (pyTruthy(sections)) {
      layout.Sections = sections;
    }
    if (pyTruthy(cta_placement)) {
      recommendations.push(`CTA Placement: ${pyStr(cta_placement)}`);
    }
    if (pyTruthy(color_strategy)) {
      colors.Strategy = color_strategy;
    }
  }

  // Add page-type specific defaults if no search results
  if (!pyTruthy(layout)) {
    layout['Max Width'] = '1200px';
    layout.Layout = 'Responsive grid';
  }

  if (recommendations.length === 0) {
    recommendations = [
      'Refer to MASTER.md for all design rules',
      'Add specific overrides as needed for this page',
    ];
  }

  return {
    page_type,
    layout,
    spacing,
    typography,
    colors,
    components,
    unique_components,
    recommendations,
  };
}

// Detect page type from context and search results.
export function _detect_page_type(context, style_results) {
  const context_lower = pyLower(context);

  // Check for common page type patterns
  const page_patterns = [
    [['dashboard', 'admin', 'analytics', 'data', 'metrics', 'stats', 'monitor', 'overview'], 'Dashboard / Data View'],
    [['checkout', 'payment', 'cart', 'purchase', 'order', 'billing'], 'Checkout / Payment'],
    [['settings', 'profile', 'account', 'preferences', 'config'], 'Settings / Profile'],
    [['landing', 'marketing', 'homepage', 'hero', 'home', 'promo'], 'Landing / Marketing'],
    [['login', 'signin', 'signup', 'register', 'auth', 'password'], 'Authentication'],
    [['pricing', 'plans', 'subscription', 'tiers', 'packages'], 'Pricing / Plans'],
    [['blog', 'article', 'post', 'news', 'content', 'story'], 'Blog / Article'],
    [['product', 'item', 'detail', 'pdp', 'shop', 'store'], 'Product Detail'],
    [['search', 'results', 'browse', 'filter', 'catalog', 'list'], 'Search Results'],
    [['empty', '404', 'error', 'not found', 'zero'], 'Empty State'],
  ];

  for (const [keywords, page_type] of page_patterns) {
    if (keywords.some((kw) => pyRe('(?<!\\w)' + pyReEscape(kw) + 's?(?!\\w)').search(context_lower) !== null)) {
      return page_type;
    }
  }

  // Fallback: try to infer from style results
  if (pyTruthy(style_results)) {
    const best_for = pyLower(_get(style_results[0], 'Best For', ''));

    if (best_for.includes('dashboard') || best_for.includes('data')) {
      return 'Dashboard / Data View';
    } else if (best_for.includes('landing') || best_for.includes('marketing')) {
      return 'Landing / Marketing';
    }
  }

  return 'General';
}

// The command-line entry point (Python: if __name__ == "__main__").
function main() {
  const parser = new ArgumentParser({ description: 'Generate Design System' });
  parser.add_argument('query', { help: "Search query (e.g., 'SaaS dashboard')" });
  parser.add_argument('--project-name', '-p', { default: null, help: 'Project name' });
  parser.add_argument('--format', '-f', { choices: ['ascii', 'markdown'], default: 'ascii', help: 'Output format' });

  const args = parser.parse_args();

  const result = generate_design_system(args.query, args.project_name, args.format);
  pyPrint(result.text);
}

// Run main() only when this file is executed directly, not when it is imported.
const isMain = (() => {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();
if (isMain) runMain(main);
