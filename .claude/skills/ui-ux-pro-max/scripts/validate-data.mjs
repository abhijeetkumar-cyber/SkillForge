#!/usr/bin/env node
// Data integrity guardrail for ui-ux-pro-max. Built-in modules only, no test
// framework dependency, so it can run as a standalone pre-publish/CI check:
//
//     node validate-data.mjs
//
// Checks, per configured domain/stack CSV:
//   - file exists
//   - header row contains every column referenced in search_cols/output_cols
//   - no duplicate primary-key values (first column) within a file
//   - any "Decision_Rules"-style JSON column parses as JSON
//
// Exits 0 with no output on success; exits 1 and prints every problem found
// on failure (fail-fast is the wrong call here -- a data change can break
// several files at once, so we want the full list in one run).
//
// JavaScript port of validate_data.py (same names, same control flow, same output).

import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  CSV_CONFIG, STACK_CONFIG, STACK_CURRENT_APPLICABILITY, _STACK_COLS, DATA_DIR,
} from './core.mjs';
import { parse_decision_rules } from './reasoning-contract.mjs';
import {
  PyCsvError, PyFloat, PyJSONDecodeError, PySystemExit, PyUnicodeDecodeError, PyValueError, pyCasefold,
  pyCharIsDecimal, pyCharIsSpace, pyCsvRows, pyFixed, pyFloat, pyInt, pyIsOsError, pyIsdigit, pyJsonLoads,
  pyLower, pyLstrip, pyMedian, pyOsErrorText, pyParseFloat, pyPath, pyPathName, pyPrint, pyRe, pyReEscape,
  pyReadCsvText, pyReadText, pyRepr, pySlice, pySorted, pySplit, pyStr, pyStrip, pyTodayIso, pyTruthy, runMain,
} from './py-compat.mjs';

// ============ PYTHON SEMANTICS HELPERS (not part of validate_data.py) ============

// Python's TypeError / AttributeError / KeyError: the Python script would stop with a traceback here.
class PyTypeError extends Error {
  constructor(message) {
    super(message);
    this.name = 'TypeError';
  }
}

// A Python tuple: prints as ('a', 'b') in f-strings.
class PyTuple extends Array {}

// Python type name of a value, for error messages.
const _type_name = (value) => {
  if (value === null || value === undefined) return 'NoneType';
  if (typeof value === 'string') return 'str';
  if (typeof value === 'boolean') return 'bool';
  if (value instanceof PyFloat) return 'float';
  if (typeof value === 'number') return Number.isInteger(value) ? 'int' : 'float';
  if (Array.isArray(value)) return 'list';
  return 'dict';
};

// str(value) / format(value, "") as an f-string writes it.
const _fmt = (value) => {
  if (value instanceof PyTuple) return `(${value.map(pyRepr).join(', ')}${value.length === 1 ? ',' : ''})`;
  return pyStr(value);
};

// Tagged template for Python f-strings: f`[${label}] ${value}` formats each value with str().
const f = (strings, ...values) => strings.reduce((out, text, index) => out + _fmt(values[index - 1]) + text);

// isinstance(value, dict) for parsed JSON and CSV rows.
const _isDict = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
  && !(value instanceof PyFloat);

// dict.get(key, default); a non-dict raises AttributeError as in Python.
const _get = (obj, key, dflt = null) => {
  if (obj instanceof Map) return obj.has(key) ? obj.get(key) : dflt;
  if (!_isDict(obj)) throw new PyTypeError(`'${_type_name(obj)}' object has no attribute 'get'`);
  return Object.hasOwn(obj, key) ? obj[key] : dflt;
};

// dict[key]: KeyError when the key is missing.
const _getitem = (obj, key) => {
  if (!_isDict(obj) || !Object.hasOwn(obj, key)) throw new PyTypeError(`KeyError: ${pyRepr(key)}`);
  return obj[key];
};

// A str argument where Python calls a str method or a regex on the value (None raises).
const _str = (value) => {
  if (typeof value !== 'string') throw new PyTypeError(`expected str, got ${_type_name(value)}`);
  return value;
};

// Python hash identity: equal keys for values Python treats as the same dict key (1 == 1.0 == True).
const _hash_key = (value) => {
  if (value instanceof PyFloat) value = value.value;
  if (value === null || value === undefined) return 'N';
  if (typeof value === 'string') return `s${value}`;
  if (typeof value === 'boolean') return `n${value ? 1 : 0}`;
  if (typeof value === 'number') return `n${value}`;
  throw new PyTypeError(`unhashable type: '${_type_name(value)}'`);
};

// A Python set for values of any hashable type.
class _HashSet {
  constructor(items = []) {
    this.map = new Map();
    for (const item of items) this.add(item);
  }

  add(value) {
    const key = _hash_key(value);
    if (!this.map.has(key)) this.map.set(key, value);
  }

  has(value) {
    return this.map.has(_hash_key(value));
  }

  get size() {
    return this.map.size;
  }

  values() {
    return [...this.map.values()];
  }

  // a == b for two sets.
  equals(other) {
    return this.size === other.size && this.values().every((value) => other.has(value));
  }

  // a - b, in this set's order.
  minus(other) {
    return this.values().filter((value) => !other.has(value));
  }
}

// A Python dict for keys of any hashable type.
class _HashDict {
  constructor() {
    this.map = new Map();
  }

  has(key) {
    return this.map.has(_hash_key(key));
  }

  get(key, dflt = null) {
    const entry = this.map.get(_hash_key(key));
    return entry ? entry[1] : dflt;
  }

  set(key, value) {
    const hashed = _hash_key(key);
    const entry = this.map.get(hashed);
    if (entry) entry[1] = value;
    else this.map.set(hashed, [key, value]);
  }
}

// value in collection, where collection is a set of str: unhashable values raise TypeError.
const _in = (value, collection) => {
  _hash_key(value);
  return collection.has(value);
};

// a == b with Python rules: True == 1 == 1.0, dicts compare by keys, list items compare by identity first.
const _eq = (a, b, inner = false) => {
  if (a instanceof PyFloat) a = a.value;
  if (b instanceof PyFloat) b = b.value;
  const numeric = (v) => typeof v === 'number' || typeof v === 'boolean';
  if (numeric(a) && numeric(b)) {
    const x = Number(a);
    const y = Number(b);
    // json's NaN is one shared object, so the identity check inside containers makes NaN equal to NaN.
    return x === y || (inner && Number.isNaN(x) && Number.isNaN(y) && typeof a === 'number' && typeof b === 'number');
  }
  if (a === null || a === undefined || b === null || b === undefined) {
    return (a === null || a === undefined) && (b === null || b === undefined);
  }
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, index) => _eq(item, b[index], true));
  }
  if (_isDict(a) && _isDict(b)) {
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) return false;
    return keys.every((key) => Object.hasOwn(b, key) && _eq(a[key], b[key], true));
  }
  return false;
};

// iter(value): str gives characters, list gives items, dict gives keys; other types raise TypeError.
const _iter = (value) => {
  if (typeof value === 'string') return [...value];
  if (Array.isArray(value)) return value;
  if (_isDict(value)) return Object.keys(value);
  throw new PyTypeError(`'${_type_name(value)}' object is not iterable`);
};

// sep.join(items): every item must be a str.
const _join = (sep, items) => {
  items.forEach((item, index) => {
    if (typeof item !== 'string') {
      throw new PyTypeError(`sequence item ${index}: expected str instance, ${_type_name(item)} found`);
    }
  });
  return items.join(sep);
};

// sorted(items) for str items: Python compares items only when there are two or more.
const _sorted_strs = (items) => {
  if (items.length >= 2 && items.some((item) => typeof item !== 'string')) {
    throw new PyTypeError("'<' not supported between instances");
  }
  return pySorted(items);
};

// set(a) == set(b), a <= b and a - b for native sets of str/None.
const _set_eq = (a, b) => a.size === b.size && [...a].every((value) => b.has(value));
const _subset = (a, b) => [...a].every((value) => b.has(value));
const _minus = (a, b) => [...a].filter((value) => !b.has(value));

// json.loads number hook: whole-number floats stay Python floats (5.0 is not an int).
const _json_float = (text) => {
  const value = Number(text);
  return Number.isInteger(value) ? pyFloat(value) : value;
};

// int(text, 16) as Python parses it (whitespace, sign, 0x prefix, underscores, Unicode decimal digits).
const _int16 = (text) => {
  let ascii = '';
  for (const ch of _str(text)) {
    if (ch.charCodeAt(0) < 128) ascii += ch;
    else if (pyCharIsDecimal(ch)) ascii += String(pyInt(ch));
    else if (pyCharIsSpace(ch)) ascii += ' ';
    else ascii += '?';
  }
  const match = /^[ \t\n\v\f\r]*([+-]?)(?:0[xX]_?)?([0-9a-fA-F](?:_?[0-9a-fA-F])*)[ \t\n\v\f\r]*$/.exec(ascii);
  if (!match) throw new PyValueError(`invalid literal for int() with base 16: ${pyRepr(text)}`);
  const value = parseInt(match[2].replace(/_/g, ''), 16);
  return match[1] === '-' ? -value : value;
};

// date.fromisoformat(value) in Python 3.9: only YYYY-MM-DD; returns the ISO text.
const _fromisoformat = (value) => {
  if (typeof value !== 'string') throw new PyTypeError('fromisoformat: argument must be str');
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(value);
  if (!match) throw new PyValueError(`Invalid isoformat string: ${pyRepr(value)}`);
  const [year, month, day] = match.slice(1).map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year < 1) throw new PyValueError(`year ${year} is out of range`);
  if (month < 1 || month > 12) throw new PyValueError('month must be in 1..12');
  if (day < 1 || day > days[month - 1]) throw new PyValueError('day is out of range for month');
  return { iso: value, year };
};

// Path.exists() / Path.is_file(): missing paths are false, other OS errors raise.
const _IGNORED_STAT_ERRORS = new Set(['ENOENT', 'ENOTDIR', 'EBADF', 'ELOOP']);
const _stat = (path) => {
  try {
    return statSync(path);
  } catch (error) {
    if (_IGNORED_STAT_ERRORS.has(error.code)) return null;
    throw error;
  }
};
const _path_exists = (path) => _stat(path) !== null;
const _path_is_file = (path) => Boolean(_stat(path)?.isFile());

// str(exc) for the exceptions the script prints.
// A Node read error on a directory has no path, while Python's names the file it opened.
const _error_text = (error, filename) => (pyIsOsError(error) ? pyOsErrorText(error, error.path ?? filename) : error.message);

// bytes.replace(b"\r\n", b"\n").
const _normalize_crlf = (bytes) => {
  const out = Buffer.alloc(bytes.length);
  let length = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] === 0x0d && bytes[i + 1] === 0x0a) {
      out[length] = 0x0a;
      i += 1;
    } else out[length] = bytes[i];
    length += 1;
  }
  return out.subarray(0, length);
};

// ============ urllib.parse (Python 3.9.6) ============

const _SCHEME_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+-.';

// str.partition(sep) and str.rpartition(sep).
const _partition = (text, sep) => {
  const index = text.indexOf(sep);
  return index < 0 ? [text, '', ''] : [text.slice(0, index), sep, text.slice(index + sep.length)];
};
const _rpartition = (text, sep) => {
  const index = text.lastIndexOf(sep);
  return index < 0 ? ['', '', text] : [text.slice(0, index), sep, text.slice(index + sep.length)];
};

// urllib.parse.SplitResult with its netloc attributes.
export class SplitResult {
  constructor(scheme, netloc, path, query, fragment) {
    this.scheme = scheme;
    this.netloc = netloc;
    this.path = path;
    this.query = query;
    this.fragment = fragment;
  }

  get _userinfo() {
    const [userinfo, haveInfo] = _rpartition(this.netloc, '@');
    if (!haveInfo) return [null, null];
    const [username, havePassword, password] = _partition(userinfo, ':');
    return [username, havePassword ? password : null];
  }

  get _hostinfo() {
    const [, , hostinfo] = _rpartition(this.netloc, '@');
    const [, haveOpenBr, bracketed] = _partition(hostinfo, '[');
    let hostname;
    let port;
    if (haveOpenBr) {
      let rest;
      [hostname, , rest] = _partition(bracketed, ']');
      [, , port] = _partition(rest, ':');
    } else {
      [hostname, , port] = _partition(hostinfo, ':');
    }
    return [hostname, port ? port : null];
  }

  get username() {
    return this._userinfo[0];
  }

  get password() {
    return this._userinfo[1];
  }

  get hostname() {
    const hostname = this._hostinfo[0];
    if (!hostname) return null;
    const [host, percent, zone] = _partition(hostname, '%');
    return pyLower(host) + percent + zone;
  }

  get port() {
    let port = this._hostinfo[1];
    if (port !== null) {
      try {
        port = pyInt(port);
      } catch (error) {
        if (error instanceof PyValueError) {
          throw new PyValueError(`Port could not be cast to integer value as ${pyRepr(port)}`);
        }
        throw error;
      }
      if (!(port >= 0 && port <= 65535)) throw new PyValueError('Port out of range 0-65535');
    }
    return port;
  }
}

// urllib.parse._splitnetloc.
function _splitnetloc(url, start = 0) {
  let delim = url.length;
  for (const c of '/?#') {
    const wdelim = url.indexOf(c, start);
    if (wdelim >= 0) delim = Math.min(delim, wdelim);
  }
  return [url.slice(start, delim), url.slice(delim)];
}

// urllib.parse._checknetloc: characters like ℀ that expand to 'a/c' under NFKC.
function _checknetloc(netloc) {
  if (!netloc || /^[\x00-\x7f]*$/.test(netloc)) return;
  const n = netloc.replaceAll('@', '').replaceAll(':', '').replaceAll('#', '').replaceAll('?', '');
  const netloc2 = n.normalize('NFKC');
  if (n === netloc2) return;
  for (const c of '/?#@:') {
    if (netloc2.includes(c)) {
      throw new PyValueError(`netloc '${netloc}' contains invalid characters under NFKC normalization`);
    }
  }
}

// urllib.parse.urlsplit(url). None is accepted as Python does (it decodes to an empty bytes URL).
export function urlsplit(url, scheme = '', allow_fragments = true) {
  if (url === null || url === undefined) url = '';
  _str(url);
  for (const b of ['\t', '\r', '\n']) {
    url = url.replaceAll(b, '');
    scheme = scheme.replaceAll(b, '');
  }
  let netloc = '';
  let query = '';
  let fragment = '';
  const i = url.indexOf(':');
  if (i > 0 && /^[A-Za-z]/.test(url)) {
    if ([...url.slice(0, i)].every((c) => _SCHEME_CHARS.includes(c))) {
      scheme = url.slice(0, i).toLowerCase();
      url = url.slice(i + 1);
    }
  }
  if (url.slice(0, 2) === '//') {
    [netloc, url] = _splitnetloc(url, 2);
    if ((netloc.includes('[') && !netloc.includes(']')) || (netloc.includes(']') && !netloc.includes('['))) {
      throw new PyValueError('Invalid IPv6 URL');
    }
  }
  if (allow_fragments && url.includes('#')) [url, , fragment] = _partition(url, '#');
  if (url.includes('?')) [url, , query] = _partition(url, '?');
  _checknetloc(netloc);
  return new SplitResult(scheme, netloc, url, query, fragment);
}

// urllib.parse.unquote_to_bytes for an ASCII string.
function _unquote_to_bytes(string) {
  const bits = string.split('%');
  if (bits.length === 1) return Buffer.from(string, 'utf8');
  const parts = [Buffer.from(bits[0], 'utf8')];
  for (const item of bits.slice(1)) {
    if (/^[0-9a-fA-F]{2}/.test(item)) {
      parts.push(Buffer.from([parseInt(item.slice(0, 2), 16)]), Buffer.from(item.slice(2), 'utf8'));
    } else {
      parts.push(Buffer.from(`%${item}`, 'utf8'));
    }
  }
  return Buffer.concat(parts);
}

// urllib.parse.unquote(string, encoding="utf-8", errors="replace").
export function unquote(string) {
  if (!string.includes('%')) return string;
  return string.replace(/[\x00-\x7f]+/g, (run) => new TextDecoder('utf-8').decode(_unquote_to_bytes(run)));
}

// urllib.parse.parse_qsl(qs) with keep_blank_values=False, strict_parsing=False, separator="&".
export function parse_qsl(qs) {
  if (qs === null || qs === undefined) qs = '';
  const r = [];
  for (const name_value of qs.split('&')) {
    if (!name_value) continue;
    const nv = _partition(name_value, '=');
    if (!nv[1]) continue;
    if (nv[2].length) {
      r.push([unquote(nv[0].replaceAll('+', ' ')), unquote(nv[2].replaceAll('+', ' '))]);
    }
  }
  return r;
}

// urllib.parse.parse_qs(qs): a Map of name -> list of values.
export function parse_qs(qs) {
  const parsed_result = new Map();
  for (const [name, value] of parse_qsl(qs)) {
    if (parsed_result.has(name)) parsed_result.get(name).push(value);
    else parsed_result.set(name, [value]);
  }
  return parsed_result;
}

const _ALWAYS_SAFE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_.-~';

// urllib.parse.quote(string, safe).
export function quote(string, safe = '/') {
  _str(string);
  if (!string) return string;
  const safeSet = new Set([..._ALWAYS_SAFE, ...safe].filter((c) => c.charCodeAt(0) < 128).map((c) => c.charCodeAt(0)));
  let out = '';
  for (const byte of Buffer.from(string, 'utf8')) {
    out += safeSet.has(byte) ? String.fromCharCode(byte) : `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
  }
  return out;
}

// urllib.parse.quote_plus(string, safe="").
export function quote_plus(string, safe = '') {
  _str(string);
  if (!string.includes(' ')) return quote(string, safe);
  return quote(string, `${safe} `).replaceAll(' ', '+');
}

// ============ CONSTANTS ============

// REASONING_FILE lives in design_system.py, not core.py -- redeclared here to
// avoid a circular import (design_system.py imports core.py).
export const REASONING_FILE = 'ui-reasoning.csv';
export const STYLE_STATUSES = new Set(['active', 'supplemental', 'deprecated']);
export const STACK_STATUSES = new Set([...STYLE_STATUSES, 'unverified']);
export const HEX_COLOR = pyRe('#[0-9A-Fa-f]{6}');
export const STYLE_ID = pyRe('[a-z0-9]+(?:-[a-z0-9]+)*');
export const WCAG_CONFORMANCE = pyRe(
  String.raw`\bWCAG\s+A{2,3}\+?\b|\bWCAG\b.{0,40}\b(?:compliant|compliance)\b`,
  'i',
);
export const WCAG_GRADE = pyRe(String.raw`\bWCAG\s+A{1,3}\b`, 'i');
export const CHART_TEXT_FALLBACK = pyRe('table|list|summary|text');
export const CHART_NON_COLOR_GUIDANCE = pyRe(
  'color alone|hue alone|alone is insufficient|only distinction|only carriers?|'
  + 'supplementary|pattern|symbol|outline|direct (?:series |group )?label|'
  + 'marker shape|label every',
);
export const CSS_IMPORT = pyRe(
  String.raw`\s*@import\s+url\((['"])(https://fonts\.googleapis\.com/css2\?[^'"]+)\1\);\s*`,
  'i',
);
export const FONT_WEIGHT = pyRe(String.raw`(?<!\d)(?:[1-9]00)(?!\d)`);
export const ICON_IMPORT = pyRe(
  String.raw`import\s*\{\s*[A-Z][A-Za-z0-9]*(?:\s*,\s*[A-Z][A-Za-z0-9]*)*\s*\}`
  + String.raw`\s*from\s*['"](?:@phosphor-icons/react|phosphor-react-native|`
  + String.raw`@heroicons/react/24/(?:outline|solid))['"]`,
);
export const ICON_USAGE_REQUIREMENTS = [
  'aria-hidden', 'text alternative', 'accessible name',
  'aria-(?:pressed|expanded)',
];
export const LANDING_QUANTIFIED_CLAIM = pyRe(
  String.raw`\b\d+(?:\.\d+)?x\b|`
  + String.raw`\b(?:increases?|reduces?)\s+(?:engagement|conversion|returns?)\b`,
  'i',
);
export const CHART_RISKS = new Set(['risk:low', 'risk:conditional', 'risk:high']);
export const ICON_ROLES = new Set(['decorative', 'meaningful', 'interactive', 'guideline']);
export const ICON_CONTEXTS = new Set(['decorative', 'meaningful', 'interactive']);
export const COLOR_CONTRAST_PAIRS = {
  'On Primary': ['Primary', 'normal-text', 4.5],
  'On Secondary': ['Secondary', 'normal-text', 4.5],
  'On Accent': ['Accent', 'normal-text', 4.5],
  Foreground: ['Background', 'normal-text', 4.5],
  'Card Foreground': ['Card', 'normal-text', 4.5],
  'Muted Foreground': ['Muted', 'normal-text', 4.5],
  'On Destructive': ['Destructive', 'normal-text', 4.5],
  Ring: ['Background', 'non-text-focus-indicator', 3.0],
};
export const PROVENANCE_KINDS = new Set(['reasoning', 'style', 'dataset-contract', 'catalog-snapshot']);
export const PROVENANCE_STATUSES = new Set(['active', 'supplemental', 'deprecated']);
export const PROVENANCE_SLAS = new Set(['manual-verified', 'needs-review']);
export const PROVENANCE_SOURCE_TYPES = new Set(['official', 'derived']);
export const PROVENANCE_APPLIES_TO = new Set([
  'search', 'design-guidance', 'design-system', 'gallery', 'style-search',
]);
export const CORE_PROVENANCE_FILES = new Set([
  'colors.csv', 'charts.csv', 'ux-guidelines.csv', 'landing.csv',
  'typography.csv', 'icons.csv', 'motion.csv', 'app-interface.csv',
  'react-performance.csv', 'stacks/html-tailwind.csv',
]);
export const CATALOG_PROVENANCE_FILES = new Set(['google-fonts.csv', 'phosphor-icons-upstream.json']);
export const CATALOG_PROVENANCE_IDS = new Set([
  'google-fonts-catalog-2026-08-13', 'phosphor-icons-catalog-2.1.1',
]);
export const FONT_LICENSES = new Set(['OFL', 'APACHE2', 'UFL']);
export const GOOGLE_FONTS_REVISION = pyRe('[0-9a-f]{40}');
export const PHOSPHOR_WEIGHTS = new Set(['thin', 'light', 'regular', 'bold', 'fill', 'duotone']);
export const OFFICIAL_SOURCE_HOSTS = new Set([
  'carbondesignsystem.com', 'developer.android.com', 'developer.apple.com',
  'developers.google.com', 'fluent2.microsoft.design', 'github.com',
  'greensock.com', 'gsap.com', 'm3.material.io', 'opensource.adobe.com',
  'react.dev', 's2.spectrum.adobe.com', 'shopify.dev',
  'design-system.service.gov.uk', 'tailwindcss.com', 'www.w3.org',
  // Map and GIS publishers cited by the Maps guidelines.
  'cheatsheetseries.owasp.org', 'docs.mapbox.com',
  'earthobservatory.nasa.gov', 'leafletjs.com', 'maplibre.org',
  'osmfoundation.org', 'pro.arcgis.com',
  // UX research publishers and a government design system cited by the
  // form error-handling guidelines.
  'baymard.com', 'designsystem.ontario.ca', 'www.nngroup.com',
]);
export const STACK_OFFICIAL_HOSTS = {
  react: new Set(['react.dev']),
  nextjs: new Set(['nextjs.org']),
  vue: new Set(['vuejs.org', 'pinia.vuejs.org']),
  svelte: new Set(['svelte.dev', 'kit.svelte.dev']),
  astro: new Set(['docs.astro.build']),
  angular: new Set(['angular.dev']),
  'html-tailwind': new Set(['tailwindcss.com']),
  shadcn: new Set(['ui.shadcn.com']),
  nuxtjs: new Set(['nuxt.com']),
  'nuxt-ui': new Set(['ui.nuxt.com']),
  'react-native': new Set(['reactnative.dev', 'react.dev']),
  flutter: new Set(['api.flutter.dev', 'docs.flutter.dev']),
  swiftui: new Set(['developer.apple.com']),
  'jetpack-compose': new Set(['developer.android.com']),
  avalonia: new Set(['docs.avaloniaui.net']),
  uwp: new Set(['learn.microsoft.com']),
  winui: new Set(['learn.microsoft.com']),
  wpf: new Set(['learn.microsoft.com']),
  uno: new Set(['platform.uno']),
  javafx: new Set(['openjfx.io', 'mkpaz.github.io', 'www.w3.org']),
  threejs: new Set(['threejs.org', 'github.com', 'www.npmjs.com', 'www.w3.org']),
  laravel: new Set(['laravel.com']),
  'pyside6-qss': new Set(['doc.qt.io', 'qfluentwidgets.com']),
};
export const REQUIRED_UX_GUIDANCE = {
  'Focus Not Obscured (Minimum)': 'Web',
  'Focus Not Obscured (Enhanced)': 'Web',
  'Focus Appearance': 'Web',
  'Dragging Movements': 'All',
  'Target Size (Minimum)': 'Web',
  'Consistent Help': 'All',
  'Redundant Entry': 'All',
  'Accessible Authentication (Minimum)': 'All',
  'Auto-Rotating Content Controls': 'All',
};

// ============ CHECKS ============

export function _relative_luminance(value) {
  if (!HEX_COLOR.fullmatch(pyTruthy(value) ? _str(value) : '')) {
    throw new PyValueError(f`invalid hex color '${value}'`);
  }
  const channels = [1, 3, 5].map((index) => parseInt(value.slice(index, index + 2), 16) / 255);
  const linear = channels.map((channel) => (channel <= 0.04045
    ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

// Return WCAG contrast for two opaque six-digit sRGB colors.
export function contrast_ratio(foreground, background) {
  const first = _relative_luminance(foreground);
  const second = _relative_luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

// Return [fieldnames or [], list(csv.DictReader(file))].
export function _read_rows(filepath) {
  const records = pyCsvRows(pyReadCsvText(filepath));
  if (records.length === 0) return [[], []];
  const header = records[0];
  const rows = [];
  for (const record of records.slice(1)) {
    if (record.length === 0) continue;
    const row = {};
    header.forEach((name, index) => {
      row[name] = index < record.length ? record[index] : null;
    });
    if (record.length > header.length) row.null = record.slice(header.length);
    rows.push(row);
  }
  return [header, rows];
}

export function _check_file(label, filepath, search_cols, output_cols, problems) {
  if (!_path_exists(filepath)) {
    problems.push(f`[${label}] missing file: ${filepath}`);
    return undefined;
  }

  let headers;
  let rows;
  try {
    [headers, rows] = _read_rows(filepath);
  } catch (e) {
    if (e instanceof PyCsvError || e instanceof PyUnicodeDecodeError || pyIsOsError(e)) {
      problems.push(f`[${label}] failed to parse ${pyPathName(filepath)}: ${_error_text(e, filepath)}`);
      return undefined;
    }
    throw e;
  }

  const header_set = new Set(headers);
  // Python iterates set(search_cols) | set(output_cols), whose order depends on str hashing;
  // this port uses first-seen order.
  for (const col of new Set([...search_cols, ...output_cols])) {
    if (!header_set.has(col)) {
      problems.push(f`[${label}] ${pyPathName(filepath)}: expected column '${col}' not found in header`);
    }
  }

  // Only check for duplicates against an actual identifier column ("No" is
  // the sequential-index convention used across this dataset). The first
  // CSV column is not reliably a unique key -- e.g. stack files use
  // "Category", which legitimately repeats across many guideline rows.
  if (header_set.has('No')) {
    const seen = new Map();
    rows.forEach((row, index) => {
      const i = index + 2; // +1 header, +1 to be 1-indexed
      const key = _get(row, 'No', '');
      if (seen.has(key)) {
        problems.push(
          f`[${label}] ${pyPathName(filepath)}: duplicate 'No' value '${key}' on rows ${seen.get(key)} and ${i}`,
        );
      } else {
        seen.set(key, i);
      }
    });
  } else if (label.startsWith('stack:')) {
    problems.push(
      f`[${label}] ${pyPathName(filepath)}: missing 'No' index column present in other stack files `
      + '(schema drift -- harmless for search, but inconsistent with the rest of data/stacks/)',
    );
  }

  return [headers, rows];
}

export function _split(value, delimiter) {
  return _str(value).split(delimiter).map((part) => pyStrip(part)).filter((part) => part);
}

export function _valid_date(value) {
  try {
    return _fromisoformat(value).iso <= pyTodayIso();
  } catch (error) {
    if (error instanceof PyTypeError || error instanceof PyValueError) return false;
    throw error;
  }
}

export function _valid_confidence(value) {
  const numeric = typeof value === 'number' || value instanceof PyFloat;
  return (
    value === null
    || (
      numeric
      && Number.isFinite(Number(value))
      && Number(value) >= 0 && Number(value) <= 1
    )
  );
}

export function _check_style_contract(styles, products, reasoning, problems,
  replacement_targets = null) {
  replacement_targets = pyTruthy(replacement_targets) ? replacement_targets : {};
  const ids = new Set();
  const lookup = new Map();
  const parents = new Map();
  const by_id = new Map();
  for (const row of styles) {
    const style_id = _get(row, 'Style ID', '');
    if (!STYLE_ID.fullmatch(_str(style_id))) {
      problems.push(f`[style] invalid Style ID '${style_id}'`);
    }
    if (ids.has(style_id)) {
      problems.push(f`[style] duplicate Style ID '${style_id}'`);
    }
    ids.add(style_id);
    by_id.set(style_id, row);
    const status = _get(row, 'Status', '');
    const parent = _get(row, 'Parent Style ID', '');
    if (!_in(status, STYLE_STATUSES)) {
      problems.push(f`[style:${style_id}] invalid Status '${status}'`);
    }
    const replacement_domain = _get(row, 'Replacement Domain', '');
    const replacement_id = _get(row, 'Replacement ID', '');
    if (status === 'supplemental' && !pyTruthy(parent)) {
      problems.push(f`[style:${style_id}] supplemental rows require Parent Style ID`);
    }
    if (status === 'deprecated') {
      const has_parent = pyTruthy(parent);
      const has_redirect = pyTruthy(replacement_domain) && pyTruthy(replacement_id);
      if (has_parent === has_redirect) {
        problems.push(
          f`[style:${style_id}] deprecated rows require exactly one parent or redirect`,
        );
      }
      if (has_redirect && !_in(replacement_id, Object.hasOwn(replacement_targets, replacement_domain)
        ? replacement_targets[replacement_domain] : new Set())) {
        problems.push(
          f`[style:${style_id}] invalid ${replacement_domain} redirect '${replacement_id}'`,
        );
      }
    } else if (pyTruthy(replacement_domain) || pyTruthy(replacement_id)) {
      problems.push(f`[style:${style_id}] only deprecated rows may redirect`);
    }
    parents.set(style_id, parent);
    for (const key of [style_id, _get(row, 'Style Category', ''), ..._split(_get(row, 'Aliases', ''), '|')]) {
      const folded = pyCasefold(_str(key));
      if (lookup.has(folded) && lookup.get(folded) !== style_id) {
        problems.push(f`[style] ambiguous identity '${key}' -> ${lookup.get(folded)}, ${style_id}`);
      }
      lookup.set(folded, style_id);
    }
  }
  for (const [style_id, parent] of parents) {
    if (pyTruthy(parent) && (!ids.has(parent) || parent === style_id)) {
      problems.push(f`[style:${style_id}] invalid parent '${parent}'`);
    }
    const seen = new Set([style_id]);
    let current = parent;
    while (pyTruthy(current)) {
      if (seen.has(current)) {
        problems.push(f`[style:${style_id}] parent cycle through '${current}'`);
        break;
      }
      seen.add(current);
      current = parents.has(current) ? parents.get(current) : '';
    }
    if (pyTruthy(parent) && _get(by_id.has(parent) ? by_id.get(parent) : {}, 'Status') !== 'active') {
      problems.push(f`[style:${style_id}] parent must target an active style`);
    }
  }
  const references = [];
  for (const row of products) {
    references.push(..._split(_get(row, 'Primary Style Recommendation', ''), '+'));
    references.push(..._split(_get(row, 'Secondary Styles', ''), ','));
  }
  for (const row of reasoning) {
    references.push(..._split(_get(row, 'Style_Priority', ''), '+'));
  }
  for (const reference of pySorted([...new Set(references)])) {
    const resolved_id = lookup.get(pyCasefold(reference));
    if (!pyTruthy(resolved_id)) {
      problems.push(f`[style] unresolved reference '${reference}'`);
    } else if (_get(styles.find((row) => _get(row, 'Style ID') === resolved_id),
      'Status') === 'deprecated') {
      problems.push(f`[style] reference targets deprecated style '${reference}'`);
    }
  }

  const performance_levels = new Set(['cost:low', 'cost:moderate', 'cost:high']);
  const accessibility_levels = new Set(['risk:low', 'risk:conditional', 'risk:high']);
  const mode_levels = new Set(['supported', 'conditional', 'not-recommended']);
  const prompt_lengths = new Map();
  for (const row of styles) {
    const style_id = _get(row, 'Style ID', '');
    if (!performance_levels.has(_str(_get(row, 'Performance', '')).split('|')[0])) {
      problems.push(f`[style:${style_id}] invalid Performance vocabulary`);
    }
    if (!accessibility_levels.has(_str(_get(row, 'Accessibility', '')).split('|')[0])) {
      problems.push(f`[style:${style_id}] invalid Accessibility vocabulary`);
    }
    const claim_text = Object.values(row).map((value) => pyStr(value)).join(' ');
    if (WCAG_CONFORMANCE.search(claim_text)) {
      problems.push(f`[style:${style_id}] accessibility conformance guarantee`);
    }
    if (pyRe(String.raw`\d+/10`).search(_str(_get(row, 'Framework Compatibility', '')))) {
      problems.push(f`[style:${style_id}] framework score is unsupported`);
    }
    if (['all frameworks', 'excellent', 'performant', 'lightweight'].some(
      (term) => pyCasefold(_str(_get(row, 'Framework Compatibility', ''))).includes(term),
    )) {
      problems.push(f`[style:${style_id}] unsupported framework guarantee`);
    }
    for (const field of ['Light Mode ✓', 'Dark Mode ✓']) {
      if (!_in(_get(row, field), mode_levels)) {
        problems.push(f`[style:${style_id}] invalid ${field} vocabulary`);
      }
    }
    if (!_in(_get(row, 'Preferred Mode'), new Set(['auto', 'light', 'dark']))) {
      problems.push(f`[style:${style_id}] invalid Preferred Mode`);
    }
    const length = pySplit(_str(_get(row, 'AI Prompt Keywords', ''))).length;
    const type = _get(row, 'Type', '');
    if (!prompt_lengths.has(type)) prompt_lengths.set(type, []);
    prompt_lengths.get(type).push(length);
    if (length > 40) {
      problems.push(f`[style:${style_id}] AI prompt exceeds 40 words`);
    }
  }
  if (pyTruthy(prompt_lengths.get('General')) && pyTruthy(prompt_lengths.get('Mobile'))) {
    const general = Number(pyMedian(prompt_lengths.get('General')));
    const mobile = Number(pyMedian(prompt_lengths.get('Mobile')));
    if (mobile > general * 1.25) {
      problems.push('[style] mobile prompt median exceeds 1.25x general median');
    }
  }
  return ids;
}

export function _check_reasoning_contract(products, colors, reasoning, style_ids, patterns, problems) {
  const semantic_sets = [
    ['products', products, 'Product Type'],
    ['colors', colors, 'Product Type'],
    ['reasoning', reasoning, 'UI_Category'],
  ];
  for (const [label, rows, key] of semantic_sets) {
    const counts = new Map();
    for (const row of rows) {
      const value = _get(row, key, '');
      counts.set(value, (counts.has(value) ? counts.get(value) : 0) + 1);
    }
    const duplicates = _sorted_strs([...counts].filter(([, count]) => count > 1).map(([value]) => value));
    if (rows.length !== 194) {
      problems.push(f`[reasoning] ${label} must contain exactly 194 rows; got ${rows.length}`);
    }
    if (duplicates.length) {
      problems.push(
        f`[reasoning] duplicate ${label} labels: ${_join(', ', duplicates)}`,
      );
    }
  }
  const product_names = new Set(products.map((row) => _get(row, 'Product Type', '')));
  const color_names = new Set(colors.map((row) => _get(row, 'Product Type', '')));
  const reasoning_names = new Set(reasoning.map((row) => _get(row, 'UI_Category', '')));
  if (!_set_eq(product_names, color_names)) {
    problems.push('[reasoning] products/colors product labels differ');
  }
  const missing = _sorted_strs(_minus(product_names, reasoning_names));
  const extra = _sorted_strs(_minus(reasoning_names, product_names));
  if (missing.length) {
    problems.push(f`[reasoning] missing exact product rows: ${_join(', ', missing)}`);
  }
  if (extra.length) {
    problems.push(f`[reasoning] unknown product rows: ${_join(', ', extra)}`);
  }
  for (const row of reasoning) {
    const category = _get(row, 'UI_Category', '');
    let rules;
    try {
      rules = parse_decision_rules(_get(row, 'Decision_Rules', ''));
    } catch (error) {
      if (error instanceof PyValueError) {
        problems.push(f`[reasoning:${category}] ${error.message}`);
        continue;
      }
      throw error;
    }
    for (const actions of Object.values(rules)) {
      for (const action of actions) {
        const [prefix, value] = pySplit(action, ':', 1);
        if (prefix === 'style' && !style_ids.has(value)) {
          problems.push(f`[reasoning:${category}] unknown style action '${value}'`);
        }
        if (prefix === 'pattern' && !patterns.has(value)) {
          problems.push(f`[reasoning:${category}] unknown pattern action '${value}'`);
        }
      }
    }
    const pattern = _get(row, 'Recommended_Pattern', '');
    if (!_in(pattern, patterns)) {
      problems.push(
        f`[reasoning:${category}] unknown Recommended_Pattern '${pattern}'`,
      );
    }
    const confidence = _get(row, 'Confidence', '');
    if (pyTruthy(confidence)) {
      try {
        const number = pyParseFloat(confidence);
        if (!(number >= 0 && number <= 1)) {
          throw new PyValueError('');
        }
      } catch (error) {
        if (!(error instanceof PyValueError)) throw error;
        problems.push(f`[reasoning:${category}] invalid Confidence '${confidence}'`);
      }
    }
  }
}

export function _check_color_contract(rows, problems) {
  for (const row of rows) {
    const product = _get(row, 'Product Type', '');
    const ratios = new Map();
    for (const [foreground, [background, role, minimum]] of Object.entries(COLOR_CONTRAST_PAIRS)) {
      let ratio;
      try {
        ratio = contrast_ratio(_get(row, foreground, ''), _get(row, background, ''));
      } catch (error) {
        if (error instanceof PyValueError) {
          problems.push(f`[color:${product}] ${error.message}`);
          continue;
        }
        throw error;
      }
      if (ratio + 1e-9 < minimum) {
        problems.push(
          f`[color:${product}] ${role} ${foreground}/${background} contrast `
          + f`${pyFixed(ratio, 2)}:1 is below ${pyFixed(minimum, 1)}:1`,
        );
      }
      ratios.set(foreground, ratio);
    }
    if (ratios.has('Muted Foreground') && ratios.has('Foreground')
        && ratios.get('Muted Foreground') > ratios.get('Foreground') + 1e-9) {
      problems.push(
        f`[color:${product}] muted text contrast exceeds primary text contrast`,
      );
    }
    try {
      const value = pyLstrip(_str(_get(row, 'Destructive', '')), '#');
      const [red, green, blue] = [0, 2, 4].map((index) => _int16(pySlice(value, index, index + 2)));
      if (green > red * 1.1 && green > blue * 1.1) {
        problems.push(f`[color:${product}] Destructive token is success green`);
      }
    } catch (error) {
      if (!(error instanceof PyValueError)) throw error;
    }
  }
}

export function _check_chart_contract(rows, problems) {
  for (const row of rows) {
    const data_type = _get(row, 'Data Type', '');
    if (_get(row, 'Accessibility Grade') !== 'deprecated: use Accessibility Risk') {
      problems.push(f`[chart:${data_type}] invalid deprecated Accessibility Grade`);
    }
    if (!_in(_get(row, 'Accessibility Risk'), CHART_RISKS)) {
      problems.push(f`[chart:${data_type}] invalid Accessibility Risk`);
    }
    const fallback = pyCasefold(_join(' ', [_get(row, 'Accessibility Notes', ''),
      _get(row, 'A11y Fallback', '')]));
    if (!CHART_TEXT_FALLBACK.search(fallback)) {
      problems.push(f`[chart:${data_type}] missing text/table/list fallback`);
    }
    if (!CHART_NON_COLOR_GUIDANCE.search(fallback)) {
      problems.push(f`[chart:${data_type}] missing non-color distinction guidance`);
    }
    if (pyStrip(_str(_get(row, 'Interactive Level', ''))) && !fallback.includes('keyboard')) {
      problems.push(f`[chart:${data_type}] missing keyboard interaction equivalent`);
    }
    if (WCAG_GRADE.search(fallback)) {
      problems.push(f`[chart:${data_type}] fallback claims WCAG conformance`);
    }
  }
}

export function _font_families(url) {
  const families = parse_qs(urlsplit(url).query);
  return families.has('family') ? families.get('family') : [];
}

export function _font_names(family_declarations) {
  return new Set(family_declarations.map((declaration) => declaration.split(':')[0].replaceAll('+', ' ')));
}

export function _configured_font_names(config) {
  return new Set(pyRe("'([^']+)'").findall(_str(config)));
}

export function _imported_weights(family_declarations) {
  const weights = new Set();
  for (const declaration of family_declarations) {
    if (!declaration.includes(':') || !declaration.includes('@')) {
      continue;
    }
    const [, axis_values] = pySplit(declaration, ':', 1);
    const parts = pySplit(axis_values, '@', 1);
    if (parts.length !== 2) throw new PyValueError('not enough values to unpack (expected 2, got 1)');
    const [axes, values] = parts;
    if (axes.includes('wght')) {
      for (const weight of FONT_WEIGHT.findall(values)) weights.add(weight);
    }
  }
  return weights;
}

export function _declared_weights(notes) {
  const weights = new Set();
  for (const match of pyRe('(?:weights?|strictly)[^.;]{0,100}', 'i').finditer(_str(notes))) {
    for (const weight of FONT_WEIGHT.findall(match.group())) weights.add(weight);
  }
  return weights;
}

export function _check_typography_contract(rows, problems) {
  for (const row of rows) {
    const pairing = _get(row, 'Font Pairing Name', '');
    const font_url = _get(row, 'Google Fonts URL', '');
    const url_families = _font_families(font_url);
    const families = _font_names(url_families);
    const configured = _configured_font_names(_get(row, 'Tailwind Config', ''));
    const named = new Set([_get(row, 'Heading Font', ''), _get(row, 'Body Font', '')]);
    if (!_subset(named, families) || !_subset(named, configured)) {
      problems.push(f`[typography:${pairing}] named/imported/configured fonts differ`);
    }
    const import_match = CSS_IMPORT.fullmatch(_str(_get(row, 'CSS Import', '')));
    if (!import_match) {
      problems.push(f`[typography:${pairing}] invalid CSS Import`);
      continue;
    }
    const import_families = _font_families(import_match.group(2));
    const sorted_url = pySorted(url_families);
    const sorted_import = pySorted(import_families);
    if (sorted_url.length !== sorted_import.length || sorted_url.some((value, index) => value !== sorted_import[index])) {
      problems.push(f`[typography:${pairing}] Google URL and CSS Import differ`);
    }
    const imported_weights = _imported_weights(url_families);
    const declared_weights = _declared_weights(_get(row, 'Notes', ''));
    if (declared_weights.size && !_subset(declared_weights, imported_weights)) {
      const missing = pySorted(_minus(declared_weights, imported_weights)).join(', ');
      problems.push(f`[typography:${pairing}] recommended weights not imported: ${missing}`);
    }
  }
}

export function _load_catalog_json(name, problems) {
  let payload;
  try {
    payload = pyJsonLoads(pyReadText(pyPath(DATA_DIR, name)), { parseFloat: _json_float });
  } catch (error) {
    if (pyIsOsError(error) || error instanceof PyJSONDecodeError) {
      problems.push(f`[catalog:${name}] invalid JSON: ${_error_text(error, pyPath(DATA_DIR, name))}`);
      return {};
    }
    throw error;
  }
  if (!_isDict(payload) || !_eq(_get(payload, 'schemaVersion'), 1)) {
    problems.push(f`[catalog:${name}] schemaVersion 1 object is required`);
    return {};
  }
  return payload;
}

export function _catalog_date(value) {
  try {
    const parsed = _fromisoformat(value);
    return parsed.year > 1970 && parsed.iso <= pyTodayIso();
  } catch (error) {
    if (error instanceof PyTypeError || error instanceof PyValueError) return false;
    throw error;
  }
}

export function _valid_google_fonts_exclusion_source(value) {
  if (typeof value !== 'string') {
    return false;
  }
  let parsed;
  let has_credentials_or_port;
  try {
    parsed = urlsplit(value);
    has_credentials_or_port = pyTruthy(parsed.username) || pyTruthy(parsed.password) || pyTruthy(parsed.port);
  } catch (error) {
    if (error instanceof PyValueError) return false;
    throw error;
  }
  if (parsed.scheme !== 'https' || has_credentials_or_port) {
    return false;
  }
  if (parsed.hostname === 'fonts.google.com') {
    return pyTruthy(parsed.path);
  }
  return parsed.hostname === 'github.com' && (
    parsed.path === '/google/fonts' || parsed.path.startsWith('/google/fonts/')
  );
}

export function _check_font_catalog(rows, licenses, typography, problems) {
  const families = rows.map((row) => _get(row, 'Family', ''));
  const family_set = new Set(families);
  if (!families.length || family_set.size !== families.length || family_set.has('')) {
    problems.push('[catalog:google-fonts] Family values must be non-empty and unique');
  }
  const available = new Map();
  for (const row of rows) {
    const family = _get(row, 'Family', '');
    if (!_catalog_date(_get(row, 'Date Added')) || !_catalog_date(_get(row, 'Last Modified'))) {
      problems.push(f`[catalog:google-fonts:${family}] invalid or suspicious date`);
    }
    const expected_url = f`https://fonts.google.com/specimen/${quote_plus(family)}`;
    if (_get(row, 'Google Fonts URL') !== expected_url) {
      problems.push(f`[catalog:google-fonts:${family}] invalid specimen URL`);
    }
    const styles = new Set(_split(_get(row, 'Styles', ''), '|'));
    if (!styles.size) {
      problems.push(f`[catalog:google-fonts:${family}] Styles cannot be empty`);
    }
    available.set(family, new Set([...styles].map((style) => (style.endsWith('i') ? style.slice(0, -1) : style))));
  }

  let source = _get(licenses, 'source');
  if (!_isDict(source)
      || !_eq(_get(source, 'repository'), 'https://github.com/google/fonts')
      || !_eq(_get(source, 'metadataFile'), 'METADATA.pb')
      || !GOOGLE_FONTS_REVISION.fullmatch(_str(_get(source, 'revision', '')))) {
    problems.push('[catalog:google-font-licenses] invalid source revision');
  }
  const entries = _get(licenses, 'families');
  const excluded = _get(licenses, 'excludedFamilies');
  if (!_eq(_get(licenses, 'familyCount'), rows.length) || !Array.isArray(entries)
      || !Array.isArray(excluded)) {
    problems.push('[catalog:google-font-licenses] invalid counts or arrays');
    return;
  }
  const licensed_names = new _HashSet();
  for (const item of entries) {
    if (!_isDict(item)) {
      problems.push('[catalog:google-font-licenses] family entry must be an object');
      continue;
    }
    const name = _get(item, 'name');
    if (typeof name !== 'string' || !name || licensed_names.has(name)
        || !_in(_get(item, 'license'), FONT_LICENSES)
        || !_eq(_get(item, 'status'), 'active')
        || !_catalog_date(_get(item, 'date_added'))
        || !_catalog_date(_get(item, 'verifiedAt'))) {
      problems.push(f`[catalog:google-font-licenses:${name}] invalid active family`);
    }
    licensed_names.add(name);
  }
  if (!licensed_names.equals(new _HashSet(family_set))) {
    problems.push('[catalog:google-font-licenses] active families must match google-fonts.csv');
  }
  const excluded_names = new _HashSet();
  for (const item of excluded) {
    const name = _isDict(item) ? _get(item, 'name') : null;
    source = _isDict(item) ? _get(item, 'source') : null;
    if (typeof name !== 'string' || !name || excluded_names.has(name)
        || family_set.has(name) || !_eq(_get(item, 'status'), 'needs-review')
        || typeof _get(item, 'reason') !== 'string' || !_get(item, 'reason')
        || !_valid_google_fonts_exclusion_source(source)
        || !_catalog_date(_get(item, 'verifiedAt'))) {
      problems.push(f`[catalog:google-font-licenses:${name}] invalid exclusion`);
    }
    excluded_names.add(name);
  }

  for (const row of typography) {
    const pairing = _get(row, 'Font Pairing Name', '');
    const declarations = _font_families(_get(row, 'Google Fonts URL', ''));
    for (const declaration of declarations) {
      const family = declaration.split(':')[0].replaceAll('+', ' ');
      if (!available.has(family)) {
        problems.push(f`[typography:${pairing}] font absent from approved catalog: ${family}`);
        continue;
      }
      let weights = _imported_weights([declaration]);
      if (!weights.size) weights = new Set(['400']);
      if (!_subset(weights, available.get(family))) {
        const missing = pySorted(_minus(weights, available.get(family))).join(', ');
        problems.push(f`[typography:${pairing}] catalog lacks ${family} weights: ${missing}`);
      }
    }
  }
}

export function _check_phosphor_catalog(curated, manifest, problems) {
  const source = _isDict(_get(manifest, 'source')) ? _get(manifest, 'source') : {};
  const imports = _isDict(_get(manifest, 'reactImports')) ? _get(manifest, 'reactImports') : {};
  const icons = _get(manifest, 'icons');
  if (!(_eq(_get(source, 'package'), '@phosphor-icons/core', true) && _eq(_get(source, 'version'), '2.1.1', true))) {
    problems.push('[catalog:phosphor] unpinned core package');
  }
  if (!(_eq(_get(source, 'reactPackage'), '@phosphor-icons/react', true)
      && _eq(_get(source, 'reactVersion'), '2.1.10', true))) {
    problems.push('[catalog:phosphor] unpinned React package');
  }
  if (!_eq(_get(manifest, 'status'), 'active') || !_catalog_date(_get(manifest, 'verifiedAt'))
      || !new _HashSet(_iter(_get(manifest, 'weights', []))).equals(new _HashSet(PHOSPHOR_WEIGHTS))
      || !_eq(imports, { clientModule: '@phosphor-icons/react', ssrModule: '@phosphor-icons/react/ssr' })
      || !Array.isArray(icons) || !_eq(_get(manifest, 'iconCount'), icons.length)) {
    problems.push('[catalog:phosphor] invalid snapshot metadata');
    return;
  }
  const names = new _HashDict();
  const components = new _HashSet();
  for (const item of icons) {
    const name = _isDict(item) ? _get(item, 'name') : null;
    const component = _isDict(item) ? _get(item, 'component') : null;
    if (!pyTruthy(name) || names.has(name) || !pyTruthy(component) || components.has(component)
        || !_eq(_get(item, 'clientImport'), f`import { ${component} } from "@phosphor-icons/react"`)
        || !_eq(_get(item, 'ssrImport'), f`import { ${component} } from "@phosphor-icons/react/ssr"`)) {
      problems.push(f`[catalog:phosphor:${name}] invalid identity or imports`);
    }
    names.set(name, component);
    components.add(component);
  }
  const phosphor_rows = curated.filter((row) => _get(row, 'Library') === 'Phosphor');
  if (!_eq(_get(manifest, 'curatedValidatedCount'), phosphor_rows.length)) {
    problems.push('[catalog:phosphor] curated validation count is stale');
  }
  for (const row of phosphor_rows) {
    const name = _get(row, 'Icon Name', '');
    const component_match = pyRe(String.raw`import\s*\{\s*([A-Za-z0-9]+)`).search(_str(_get(row, 'Import Code', '')));
    const component = component_match ? component_match.group(1) : '';
    if (!_eq(names.get(name), component)) {
      problems.push(f`[catalog:phosphor:${name}] curated icon is absent or mismatched`);
    }
  }
}

export function _check_catalog_summary(summary, licenses, phosphor, problems) {
  if (!_catalog_date(_get(summary, 'verifiedAt'))) {
    problems.push('[catalog:summary] invalid verifiedAt');
  }
  const counts = _isDict(_get(summary, 'counts')) ? _get(summary, 'counts') : {};
  const styles = _read_rows(pyPath(DATA_DIR, 'styles.csv'))[1];
  const count = (predicate) => styles.filter(predicate).length;
  const expected = {
    styles: {
      total: styles.length,
      searchable: count((row) => _get(row, 'Status') !== 'deprecated'),
      active: count((row) => _get(row, 'Status') === 'active'),
      supplemental: count((row) => _get(row, 'Status') === 'supplemental'),
      deprecated: count((row) => _get(row, 'Status') === 'deprecated'),
    },
    products: _read_rows(pyPath(DATA_DIR, 'products.csv'))[1].length,
    palettes: _read_rows(pyPath(DATA_DIR, 'colors.csv'))[1].length,
    reasoningProfiles: _read_rows(pyPath(DATA_DIR, REASONING_FILE))[1].length,
    fontPairings: _read_rows(pyPath(DATA_DIR, 'typography.csv'))[1].length,
    googleFonts: _read_rows(pyPath(DATA_DIR, 'google-fonts.csv'))[1].length,
    curatedIcons: _read_rows(pyPath(DATA_DIR, 'icons.csv'))[1].length,
    upstreamPhosphorIcons: _get(phosphor, 'iconCount'),
    uxGuidelines: _read_rows(pyPath(DATA_DIR, 'ux-guidelines.csv'))[1].length,
    motionPresets: _read_rows(pyPath(DATA_DIR, 'motion.csv'))[1].length,
    chartTypes: _read_rows(pyPath(DATA_DIR, 'charts.csv'))[1].length,
    stacks: Object.keys(STACK_CONFIG).length,
    stackGuidelines: Object.values(STACK_CONFIG).reduce(
      (total, config) => total + _read_rows(pyPath(DATA_DIR, config.file))[1].length, 0,
    ),
  };
  for (const [key, value] of Object.entries(expected)) {
    if (!_eq(_get(counts, key), value)) {
      problems.push(f`[catalog:summary] stale count for ${key}`);
    }
  }
  const snapshots = _isDict(_get(summary, 'snapshots')) ? _get(summary, 'snapshots') : {};
  for (const name of ['google-fonts.csv', 'google-font-licenses.json', 'icons.csv', 'phosphor-icons-upstream.json']) {
    // Line endings are normalized so the check matches
    // generate-catalog-summary.py on CRLF checkouts too.
    const digest = createHash('sha256').update(
      _normalize_crlf(readFileSync(pyPath(DATA_DIR, name))),
    ).digest('hex');
    if (!_eq(_get(snapshots, name), { sha256: digest })) {
      problems.push(f`[catalog:summary] stale snapshot for ${name}`);
    }
  }
  const policy = _get(summary, 'promotionPolicy');
  if (!_eq(policy, {
    changedFamilySetRequiresExplicitApproval: true,
    relevanceGateRequired: true,
    unlicensedFamiliesExcluded: true,
  })) {
    problems.push('[catalog:summary] invalid promotion policy');
  }
  const pending = pySorted(
    _iter(_get(licenses, 'excludedFamilies', [])).filter((item) => _isDict(item))
      .map((item) => ({ family: _get(item, 'name'), reason: _get(item, 'reason') })),
    (item) => {
      const family = _get(item, 'family');
      return pyCasefold(pyTruthy(family) ? _str(family) : '');
    },
  );
  if (!_eq(_get(summary, 'pendingCandidates'), pending)) {
    problems.push('[catalog:summary] pending candidates do not match exclusions');
  }
}

export function _check_catalog_contract(domain_rows, problems) {
  if (_path_exists(pyPath(DATA_DIR, '.google-font-refresh.incomplete.json'))) {
    problems.push('[catalog:google-fonts] incomplete refresh marker requires review');
  }
  const licenses = _load_catalog_json('google-font-licenses.json', problems);
  const phosphor = _load_catalog_json('phosphor-icons-upstream.json', problems);
  const summary = _load_catalog_json('catalog-summary.json', problems);
  if (pyTruthy(licenses)) {
    _check_font_catalog(_get(domain_rows, 'google-fonts', []), licenses,
      _get(domain_rows, 'typography', []), problems);
  }
  if (pyTruthy(phosphor)) {
    _check_phosphor_catalog(_get(domain_rows, 'icons', []), phosphor, problems);
  }
  if (pyTruthy(summary)) {
    _check_catalog_summary(summary, licenses, phosphor, problems);
  }
}

export function _check_icon_contract(rows, problems) {
  for (const row of rows) {
    const icon = _get(row, 'Icon Name', '');
    const role = _get(row, 'Semantic Role', '');
    const contexts = new Set(_split(_get(row, 'Allowed Contexts', ''), '|'));
    const usage = _get(row, 'Usage', '');
    if (!_in(role, ICON_ROLES)) {
      problems.push(f`[icons:${icon}] invalid Semantic Role '${role}'`);
    }
    if (!_set_eq(contexts, ICON_CONTEXTS)) {
      problems.push(f`[icons:${icon}] incomplete contextual semantics`);
    }
    if (pyRe(String.raw`[㐀-鿿]`).search(_str(usage))) {
      problems.push(f`[icons:${icon}] Usage must use canonical English`);
    }
    const imports = _get(row, 'Import Code', '');
    if (_str(imports).includes('IconName') || !ICON_IMPORT.search(imports)) {
      problems.push(f`[icons:${icon}] invalid or placeholder icon import`);
    }
    if (ICON_USAGE_REQUIREMENTS.some((pattern) => !pyRe(pattern, 'i').search(usage))) {
      problems.push(f`[icons:${icon}] incomplete contextual accessibility guidance`);
    }
  }
}

export function _check_ux_contract(rows, problems) {
  const ux_by_issue = new Map(rows.map((row) => [_get(row, 'Issue', ''), row]));
  for (const issue of pySorted(Object.keys(REQUIRED_UX_GUIDANCE).filter((key) => !ux_by_issue.has(key)))) {
    problems.push(f`[ux] missing WCAG 2.2 guidance '${issue}'`);
  }
  for (const [issue, platform] of Object.entries(REQUIRED_UX_GUIDANCE)) {
    const row = ux_by_issue.has(issue) ? ux_by_issue.get(issue) : {};
    if (pyTruthy(row) && (_get(row, 'Platform') !== platform
                    || !_in(_get(row, 'Severity'), new Set(['Medium', 'High', 'Critical'])))) {
      problems.push(f`[ux:${issue}] shifted or invalid semantic fields`);
    }
  }
}

export function _check_motion_contract(rows, problems) {
  for (const row of rows) {
    const text = pyCasefold(_join(' ', Object.values(row)));
    if (!text.includes('reduced-motion') && !text.includes('user-controlled')) {
      problems.push(f`[motion:${_get(row, 'No')}] missing explicit motion opt-out`);
    }
  }
}

export function _check_app_interface_contract(rows, problems) {
  const native_target = rows.find((row) => _get(row, 'Issue') === 'Touch Target Size') ?? {};
  const found = new Set(pyRe('44pt|48dp').findall(_join(' ', Object.values(native_target))));
  if (!_subset(new Set(['44pt', '48dp']), found)) {
    problems.push('[web:Touch Target Size] must distinguish iOS 44pt and Android 48dp');
  }
}

export function _check_react_contract(rows, problems) {
  const react_text = rows.map((row) => _join(' ', Object.values(row))).join('\n');
  if (react_text.includes('useLatest')) {
    problems.push('[react] unqualified community useLatest guidance is not allowed');
  }
  const effect_event = rows.find((row) => _get(row, 'Issue') === 'Effect Events') ?? {};
  const effect_text = pyCasefold(_join(' ', Object.values(effect_event)));
  if (!['inside effects', 'dependencies'].every((phrase) => effect_text.includes(phrase))) {
    problems.push('[react:Effect Events] current scope/dependency guidance is required');
  }
}

export function _check_landing_claims(rows, problems) {
  for (const row of rows) {
    const optimization = _str(_get(row, 'Conversion Optimization', ''));
    if (optimization.includes('%')
        || LANDING_QUANTIFIED_CLAIM.search(optimization)
        || pyCasefold(optimization).includes('best conversion')) {
      problems.push(
        f`[landing:${_get(row, 'Pattern Name')}] unsupported quantitative claim`,
      );
    }
  }
}

export function _check_core_data_contract(domain_rows, problems) {
  _check_color_contract(_get(domain_rows, 'color', []), problems);
  _check_chart_contract(_get(domain_rows, 'chart', []), problems);
  _check_typography_contract(_get(domain_rows, 'typography', []), problems);
  _check_icon_contract(_get(domain_rows, 'icons', []), problems);
  _check_ux_contract(_get(domain_rows, 'ux', []), problems);
  _check_motion_contract(_get(domain_rows, 'gsap', []), problems);
  _check_app_interface_contract(_get(domain_rows, 'web', []), problems);
  _check_react_contract(_get(domain_rows, 'react', []), problems);
  _check_landing_claims(_get(domain_rows, 'landing', []), problems);
}

export function _valid_provenance_source(source, source_index, identity, problems) {
  if (!_isDict(source)) {
    problems.push(
      f`[provenance] source ${source_index} for ${identity} must be an object`,
    );
    return false;
  }

  const source_type = _get(source, 'type');
  const ref = _get(source, 'ref');
  if (!_in(source_type, PROVENANCE_SOURCE_TYPES) || typeof ref !== 'string') {
    problems.push(f`[provenance] invalid source for ${identity}`);
    return false;
  }
  if (source_type === 'official') {
    const parsed = urlsplit(ref);
    if (parsed.scheme !== 'https' || !_in(parsed.hostname, OFFICIAL_SOURCE_HOSTS)) {
      problems.push(f`[provenance] unapproved official source for ${identity}`);
      return false;
    }
  } else if (!ref || urlsplit(ref).scheme) {
    problems.push(
      f`[provenance] derived source must use a local dataset reference for ${identity}`,
    );
    return false;
  }
  return true;
}

// Validate curated-stack applicability and official high-impact sources.
export function _check_stack_freshness_contract(stack, rows, problems) {
  if (!Object.hasOwn(STACK_OFFICIAL_HOSTS, stack)) {
    return;
  }

  let active_count = 0;
  for (const row of rows) {
    const identity = f`[stack:${stack}:${_get(row, 'No', '?')}]`;
    const status = _get(row, 'Status', '');
    const applies_to = pyCasefold(pyStrip(_str(_get(row, 'Applies To', ''))));
    if (!Object.hasOwn(STACK_CURRENT_APPLICABILITY, stack)) throw new PyTypeError(`KeyError: ${pyRepr(stack)}`);
    const expected = STACK_CURRENT_APPLICABILITY[stack];
    if (!applies_to || !applies_to.startsWith(stack)) {
      problems.push(f`${identity} Applies To must start with '${stack}'`);
    } else if (status === 'active' && !applies_to.startsWith(expected)) {
      problems.push(f`${identity} Applies To must target '${expected}'`);
    }
    if (status === 'active') {
      active_count += 1;
      if (applies_to.includes('legacy')) {
        problems.push(f`${identity} active row cannot target legacy versions`);
      }
    } else if (status === 'deprecated' && !applies_to.includes('legacy')) {
      problems.push(f`${identity} deprecated row must be visibly legacy`);
    } else if (status === 'unverified') {
      problems.push(f`${identity} curated stack row cannot remain unverified`);
    }

    if (!_in(_get(row, 'Severity'), new Set(['Critical', 'High']))) {
      continue;
    }
    const docs_url = _get(row, 'Docs URL', '');
    const parsed = urlsplit(docs_url);
    if (parsed.scheme !== 'https' || !_in(parsed.hostname, STACK_OFFICIAL_HOSTS[stack])) {
      problems.push(f`${identity} Critical/High row requires an official Docs URL`);
    }
    if (!_valid_date(_get(row, 'Verified At', ''))) {
      problems.push(f`${identity} Critical/High row requires ISO Verified At`);
    }
  }

  if (!active_count && stack !== 'uwp') {
    problems.push(f`[stack:${stack}] requires at least one active current row`);
  }
}

export function _valid_dataset_source_key(source_file, source_key, identity, problems) {
  if (!_in(source_file, CORE_PROVENANCE_FILES)) {
    problems.push(f`[provenance] unknown dataset-contract sourceFile for ${identity}`);
    return false;
  }
  const path = pyPath(DATA_DIR, source_file);
  let headers;
  let rows;
  try {
    [headers, rows] = _read_rows(path);
  } catch (error) {
    if (error instanceof PyCsvError || error instanceof PyUnicodeDecodeError || pyIsOsError(error)) {
      problems.push(f`[provenance] unreadable sourceFile for ${identity}`);
      return false;
    }
    throw error;
  }
  const scope = _isDict(source_key) ? _get(source_key, 'Scope') : null;
  if (typeof scope !== 'string' || !scope.startsWith('No ')) {
    problems.push(f`[provenance] dataset scope must bind rows for ${identity}`);
    return false;
  }
  const row_part = scope.split(';')[0];
  const referenced = new Set(pyRe(String.raw`\b\d+\b`).findall(row_part).map((value) => pyInt(value)));
  for (const [start, end] of pyRe(String.raw`(\d+)\s*-\s*(\d+)`).findall(row_part)) {
    for (let value = pyInt(start); value < pyInt(end) + 1; value += 1) referenced.add(value);
  }
  const row_ids = new Set(rows.filter((row) => pyIsdigit(_str(_get(row, 'No', ''))))
    .map((row) => pyInt(_getitem(row, 'No'))));
  if (!referenced.size || !_subset(referenced, row_ids)) {
    problems.push(f`[provenance] dataset scope references unknown rows for ${identity}`);
    return false;
  }
  const semantic_headers = headers.filter((header) => header !== 'No');
  if (!semantic_headers.some(
    (header) => pyRe(String.raw`\b${pyReEscape(header)}\b`, 'i').search(scope),
  )) {
    problems.push(f`[provenance] dataset scope must bind source fields for ${identity}`);
    return false;
  }
  return true;
}

export function _valid_catalog_source_key(source_file, source_key, identity, problems) {
  if (!_in(source_file, CATALOG_PROVENANCE_FILES)) {
    problems.push(f`[provenance] unknown catalog sourceFile for ${identity}`);
    return false;
  }
  if (!_path_is_file(pyPath(DATA_DIR, source_file))) {
    problems.push(f`[provenance] missing catalog sourceFile for ${identity}`);
    return false;
  }
  const snapshot = _isDict(source_key) ? _get(source_key, 'Snapshot') : null;
  const count = _isDict(source_key) ? _get(source_key, 'Count') : null;
  if (!_eq(snapshot, 'catalog-summary.json') || typeof count === 'boolean'
      || !(typeof count === 'number' && Number.isInteger(count)) || count <= 0) {
    problems.push(f`[provenance] catalog sourceKey must bind snapshot and count for ${identity}`);
    return false;
  }
  let expected_count;
  try {
    if (source_file.endsWith('.csv')) {
      expected_count = _read_rows(pyPath(DATA_DIR, source_file))[1].length;
    } else {
      const payload = pyJsonLoads(pyReadText(pyPath(DATA_DIR, source_file)), { parseFloat: _json_float });
      expected_count = _get(payload, 'iconCount');
    }
  } catch (error) {
    if (error instanceof PyCsvError || error instanceof PyJSONDecodeError || pyIsOsError(error)
        || error instanceof PyUnicodeDecodeError) {
      problems.push(f`[provenance] unreadable catalog sourceFile for ${identity}`);
      return false;
    }
    throw error;
  }
  if (!_eq(count, expected_count)) {
    problems.push(f`[provenance] catalog count is stale for ${identity}`);
    return false;
  }
  return true;
}

export function _check_provenance(reasoning, styles, problems) {
  const path = pyPath(DATA_DIR, 'data-provenance.json');
  let payload;
  try {
    payload = pyJsonLoads(pyReadText(path), { parseFloat: _json_float });
  } catch (error) {
    if (pyIsOsError(error) || error instanceof PyJSONDecodeError) {
      problems.push(f`[provenance] invalid data-provenance.json: ${_error_text(error, path)}`);
      return;
    }
    throw error;
  }
  if (!_isDict(payload) || !_eq(_get(payload, 'schemaVersion'), 1)
      || !Array.isArray(_get(payload, 'records'))) {
    problems.push('[provenance] schemaVersion 1 and records array are required');
    return;
  }
  const covered = new _HashSet();
  const covered_styles = new _HashSet();
  const identities = new Set();
  const valid_records = [];
  _getitem(payload, 'records').forEach((record, index) => {
    if (!_isDict(record)) {
      problems.push(f`[provenance] record ${index} must be an object`);
      return;
    }
    const identity = PyTuple.of(_get(record, 'entityKind'), _get(record, 'entityId'));
    if (!_in(identity[0], PROVENANCE_KINDS) || typeof identity[1] !== 'string' || !identity[1]) {
      problems.push(f`[provenance] invalid identity at record ${index}`);
      return;
    }
    const identity_key = `${identity[0]}\u0000${identity[1]}`;
    if (identities.has(identity_key)) {
      problems.push(f`[provenance] duplicate identity ${identity}`);
    }
    identities.add(identity_key);
    if (!_in(_get(record, 'status'), PROVENANCE_STATUSES)) {
      problems.push(f`[provenance] invalid status for ${identity}`);
    }
    if (!_in(_get(record, 'sla'), PROVENANCE_SLAS)) {
      problems.push(f`[provenance] invalid sla for ${identity}`);
    }
    if (!_valid_date(_get(record, 'verifiedAt'))) {
      problems.push(f`[provenance] invalid verifiedAt for ${identity}`);
    }
    if (typeof _get(record, 'sourceFile') !== 'string' || !_get(record, 'sourceFile')) {
      problems.push(f`[provenance] sourceFile required for ${identity}`);
    }
    if (!_isDict(_get(record, 'sourceKey')) || !pyTruthy(_get(record, 'sourceKey'))) {
      problems.push(f`[provenance] sourceKey object required for ${identity}`);
    }
    const applies_to = _get(record, 'appliesTo');
    if (!Array.isArray(applies_to) || !applies_to.length
        || applies_to.some((value) => !_in(value, PROVENANCE_APPLIES_TO))) {
      problems.push(f`[provenance] invalid appliesTo for ${identity}`);
    }
    const confidence = _get(record, 'confidence');
    if (!_valid_confidence(confidence)) {
      problems.push(f`[provenance] invalid confidence for ${identity}`);
    }
    let sources = _get(record, 'sources');
    if (!Array.isArray(sources) || !sources.length) {
      problems.push(f`[provenance] sources required for ${identity}`);
      sources = [];
    }
    const valid_sources = sources.filter(
      (source, source_index) => _valid_provenance_source(source, source_index, identity, problems),
    );
    const source_types = new Set(valid_sources.map((source) => _getitem(source, 'type')));
    if (_get(record, 'sla') === 'manual-verified' && _subset(source_types, new Set(['derived']))) {
      problems.push(
        f`[provenance] ${identity} cannot be manual-verified from derived sources only`,
      );
    }
    let source_key = _get(record, 'sourceKey');
    source_key = _isDict(source_key) ? source_key : {};
    if (identity[0] === 'reasoning' && pyTruthy(_get(source_key, 'UI_Category'))) {
      covered.add(_getitem(source_key, 'UI_Category'));
    }
    if (identity[0] === 'style' && pyTruthy(_get(source_key, 'Style ID'))) {
      covered_styles.add(_getitem(source_key, 'Style ID'));
    }
    let source_key_valid = true;
    if (identity[0] === 'dataset-contract') {
      source_key_valid = _valid_dataset_source_key(
        _get(record, 'sourceFile'), source_key, identity, problems,
      );
    } else if (identity[0] === 'catalog-snapshot') {
      source_key_valid = _valid_catalog_source_key(
        _get(record, 'sourceFile'), source_key, identity, problems,
      );
    }
    if (valid_sources.length && source_key_valid) {
      valid_records.push(record);
    }
  });
  const new_rows = new _HashSet(reasoning.filter((row) => pyInt(_get(row, 'No', 0)) >= 162)
    .map((row) => _getitem(row, 'UI_Category')));
  if (new_rows.minus(covered).length) {
    problems.push(f`[provenance] missing new reasoning rows: ${_join(', ', _sorted_strs(new_rows.minus(covered)))}`);
  }
  const new_styles = new _HashSet(styles.filter((row) => pyInt(_get(row, 'No', 0)) > 85)
    .map((row) => _getitem(row, 'Style ID')));
  if (new_styles.minus(covered_styles).length) {
    problems.push(
      f`[provenance] missing new style rows: ${_join(', ', _sorted_strs(new_styles.minus(covered_styles)))}`,
    );
  }
  const core_files = new _HashSet(valid_records.filter((record) => _get(record, 'entityKind') === 'dataset-contract'
    && _iter(_get(record, 'sources', [])).some((source) => _isDict(source) && _get(source, 'type') === 'official'))
    .map((record) => _get(record, 'sourceFile')));
  const missing_core = [...CORE_PROVENANCE_FILES].filter((name) => !core_files.has(name));
  if (missing_core.length) {
    problems.push(
      `[provenance] missing official core dataset records: ${pySorted(missing_core).join(', ')}`,
    );
  }
  const catalog_ids = new _HashSet(valid_records.filter((record) => _get(record, 'entityKind') === 'catalog-snapshot'
    && _iter(_get(record, 'sources', [])).some((source) => _isDict(source) && _get(source, 'type') === 'official'))
    .map((record) => _get(record, 'entityId')));
  const missing_catalog = [...CATALOG_PROVENANCE_IDS].filter((name) => !catalog_ids.has(name));
  if (missing_catalog.length) {
    problems.push(
      `[provenance] missing official catalog snapshots: ${pySorted(missing_catalog).join(', ')}`,
    );
  }
}

// Return every semantic data problem without terminating the process.
export function validate() {
  const problems = [];
  const domain_rows = new Map();

  for (const [domain, config] of Object.entries(CSV_CONFIG)) {
    const [, rows] = _check_file(
      f`domain:${domain}`, pyPath(DATA_DIR, config.file),
      config.search_cols, config.output_cols, problems,
    ) ?? [[], []];
    domain_rows.set(domain, rows);
  }

  for (const [stack, config] of Object.entries(STACK_CONFIG)) {
    const [headers, rows] = _check_file(
      f`stack:${stack}`, pyPath(DATA_DIR, config.file),
      _STACK_COLS.search_cols, _STACK_COLS.output_cols, problems,
    ) ?? [[], []];
    const required = new Set(['Applies To', 'Status', 'Verified At']);
    if (headers.length && !_subset(required, new Set(headers))) {
      problems.push(f`[stack:${stack}] missing contract fields ${pySorted(_minus(required, new Set(headers)))}`);
    }
    for (const row of rows) {
      const status = _get(row, 'Status', '');
      const verified = _get(row, 'Verified At', '');
      if (!_in(status, STACK_STATUSES)) {
        problems.push(f`[stack:${stack}] invalid Status '${status}'`);
      }
      if (status !== 'unverified' && !_valid_date(verified)) {
        problems.push(f`[stack:${stack}] active rows require ISO Verified At`);
      }
    }
    _check_stack_freshness_contract(stack, rows, problems);
  }

  const reasoning_path = pyPath(DATA_DIR, REASONING_FILE);
  let reasoning;
  if (_path_exists(reasoning_path)) {
    [, reasoning] = _check_file(
      'reasoning', reasoning_path, ['UI_Category'],
      ['UI_Category', 'Decision_Rules', 'Reasoning', 'Confidence'], problems,
    ) ?? [[], []];
  } else {
    problems.push(f`[reasoning] missing file: ${reasoning_path}`);
    reasoning = [];
  }

  const styles = _get(domain_rows, 'style', []);
  const products = _get(domain_rows, 'product', []);
  const colors = _get(domain_rows, 'color', []);
  const landing = _get(domain_rows, 'landing', []);
  const patterns = new Set(landing.map((row) => _get(row, 'Pattern Name', '')));
  for (const row of landing) {
    for (const alias of _split(_get(row, 'Aliases', ''), '|')) patterns.add(alias);
  }
  const pattern_ids = new Set(landing.map((row) => _get(row, 'Pattern ID', '')));
  if (pattern_ids.size !== landing.length || pattern_ids.has('')) {
    problems.push('[landing] Pattern ID values must be non-empty and unique');
  }
  const landing_identities = new Map();
  for (const row of landing) {
    const identities = [_get(row, 'Pattern ID', ''), _get(row, 'Pattern Name', '')];
    identities.push(..._split(_get(row, 'Aliases', ''), '|'));
    for (const identity of identities) {
      const folded = pyCasefold(pyStrip(_str(identity)));
      const owner = landing_identities.get(folded);
      if (!folded) {
        problems.push('[landing] Pattern Name values must be non-empty');
      } else if (pyTruthy(owner) && owner !== _get(row, 'Pattern ID')) {
        problems.push(
          f`[landing] ambiguous identity '${identity}' -> ${owner}, `
          + f`${_get(row, 'Pattern ID')}`,
        );
      } else {
        landing_identities.set(folded, _get(row, 'Pattern ID'));
      }
    }
  }
  const style_ids = _check_style_contract(
    styles, products, reasoning, problems,
    { landing: pattern_ids, style: new Set(styles.map((row) => _get(row, 'Style ID', ''))) },
  );
  _check_reasoning_contract(products, colors, reasoning, style_ids, patterns, problems);
  _check_core_data_contract(domain_rows, problems);
  _check_catalog_contract(domain_rows, problems);
  for (const row of landing) {
    const sections = _str(_get(row, 'Section Order', '')).split(' > ');
    if (sections.length < 2 || sections.some((part) => pyRe(String.raw`^\d+\.\s`).match(part))) {
      problems.push(f`[landing:${_get(row, 'Pattern Name')}] invalid Section Order delimiter`);
    }
  }
  _check_provenance(reasoning, styles, problems);

  return problems;
}

export function main() {
  const problems = validate();

  if (problems.length) {
    pyPrint(`FAILED: ${problems.length} data integrity issue(s) found:\n`);
    for (const p of problems) {
      pyPrint(`  - ${p}`);
    }
    throw new PySystemExit(1);
  }

  pyPrint(`OK: validated ${Object.keys(CSV_CONFIG).length} domain files, ${Object.keys(STACK_CONFIG).length} stack files, and ui-reasoning.csv`);
  throw new PySystemExit(0);
}

// Run main only when this file is executed directly (python's __name__ == "__main__").
const _isMain = (() => {
  try {
    return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();
if (_isMain) {
  runMain(main);
}
