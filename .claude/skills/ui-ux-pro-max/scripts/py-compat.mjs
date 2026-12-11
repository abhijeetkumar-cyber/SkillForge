// Python 3 behaviour for the ui-ux-pro-max scripts, written for Node 22.22+ with built-in modules only.
// The JS ports call these helpers wherever Python and JavaScript give different results.
// Unicode tables at the end of this file come from Python 3.9 unicodedata (Unicode 13.0).

import { readFileSync, writeSync } from 'node:fs';
import { posix as posixPath } from 'node:path';

// ============ ERRORS ============

// Python's ValueError: the ports throw it where the Python code raises ValueError.
export class PyValueError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValueError';
  }
}

// Python's json.JSONDecodeError (a ValueError) with the same message format.
export class PyJSONDecodeError extends PyValueError {
  constructor(msg, doc, pos) {
    const cpPos = codePointIndex(doc, pos);
    const before = doc.slice(0, pos);
    const lineno = before.split('\n').length;
    const lastNewline = before.lastIndexOf('\n');
    const colno = cpPos - (lastNewline === -1 ? -1 : codePointIndex(doc, lastNewline));
    super(`${msg}: line ${lineno} column ${colno} (char ${cpPos})`);
    this.name = 'JSONDecodeError';
    this.msg = msg;
    this.pos = cpPos;
    this.lineno = lineno;
    this.colno = colno;
  }
}

// Python's csv.Error.
export class PyCsvError extends Error {
  constructor(message) {
    super(message);
    this.name = 'csv.Error';
  }
}

// Python's UnicodeDecodeError for invalid UTF-8 bytes.
export class PyUnicodeDecodeError extends PyValueError {
  constructor(message) {
    super(message);
    this.name = 'UnicodeDecodeError';
  }
}

// sys.exit(code): thrown, then caught by runMain() so pending output is not cut off.
export class PySystemExit extends Error {
  constructor(code = 0) {
    super(`SystemExit(${code})`);
    this.name = 'SystemExit';
    this.code = code;
  }
}

// ============ UNICODE TABLES ============

// Parsed range tables, built the first time each one is used.
const parsedRanges = new Map();

// Return a sorted array of [start, end] code point pairs for a table name.
function rangesOf(name) {
  let ranges = parsedRanges.get(name);
  if (!ranges) {
    const encoded = TABLES.ranges[name];
    ranges = encoded === '' ? [] : encoded.split(',').map((part) => {
      const [a, b] = part.split('-');
      const start = parseInt(a, 16);
      return [start, b === undefined ? start : parseInt(b, 16)];
    });
    parsedRanges.set(name, ranges);
  }
  return ranges;
}

// True when the code point is inside one of the table's ranges (binary search).
function inTable(name, cp) {
  const ranges = rangesOf(name);
  let lo = 0;
  let hi = ranges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cp < ranges[mid][0]) hi = mid - 1;
    else if (cp > ranges[mid][1]) lo = mid + 1;
    else return true;
  }
  return false;
}

// Code point of a one-character string.
const cpOf = (ch) => ch.codePointAt(0);

// Predicates for one character, as Python str methods give them.
export const pyCharIsAlpha = (ch) => inTable('alpha', cpOf(ch));
export const pyCharIsAlnum = (ch) => ch !== '_' && inTable('word', cpOf(ch));
export const pyCharIsDecimal = (ch) => inTable('decimal', cpOf(ch));
export const pyCharIsDigit = (ch) => inTable('digit', cpOf(ch));
export const pyCharIsSpace = (ch) => inTable('space', cpOf(ch));
export const pyCharIsCased = (ch) => inTable('cased', cpOf(ch));
export const pyCharIsPrintable = (ch) => !inTable('nonprint', cpOf(ch));
// re's \w for one character: str.isalnum() or "_".
export const pyCharIsWord = (ch) => inTable('word', cpOf(ch));
// unicodedata.category(ch) in ("Mn", "Me", "Cf", "Cc").
export const pyCharIsZeroWidthCategory = (ch) => inTable('zerowidth', cpOf(ch));
// unicodedata.east_asian_width(ch) in ("W", "F").
export const pyCharIsWide = (ch) => inTable('wide', cpOf(ch));

// For a letter (isalpha) with bidi class R or AL: "ar" when its unicodedata name starts with
// "ARABIC ", "he" for "HEBREW ", "und" for the other right-to-left letters; null otherwise.
export function pyRtlLetterLang(ch) {
  const cp = cpOf(ch);
  if (inTable('rtl_ar', cp)) return 'ar';
  if (inTable('rtl_he', cp)) return 'he';
  if (inTable('rtl_und', cp)) return 'und';
  return null;
}

// Apply a whole-string predicate the way Python does: true only for a non-empty string of matching characters.
function allChars(s, test) {
  if (s.length === 0) return false;
  for (const ch of s) if (!test(ch)) return false;
  return true;
}

export const pyIsalpha = (s) => allChars(s, pyCharIsAlpha);
export const pyIsalnum = (s) => allChars(s, pyCharIsAlnum);
export const pyIsdecimal = (s) => allChars(s, pyCharIsDecimal);
export const pyIsdigit = (s) => allChars(s, pyCharIsDigit);
export const pyIsspace = (s) => allChars(s, pyCharIsSpace);

// ============ CASE MAPPING ============

// Map each character, using Python's mapping where Node's differs.
function mapChars(s, exceptions, jsMap) {
  let out = '';
  for (const ch of s) {
    const special = exceptions[cpOf(ch).toString(16)];
    out += special !== undefined ? special : jsMap(ch);
  }
  return out;
}

// True when the string has a character whose mapping differs between Python and Node.
function hasException(s, exceptions) {
  for (const ch of s) if (exceptions[cpOf(ch).toString(16)] !== undefined) return true;
  return false;
}

// str.lower(): whole-string toLowerCase keeps the final-sigma rule Python also applies.
export function pyLower(s) {
  const exc = TABLES.caseExceptions.lower;
  return hasException(s, exc) ? mapChars(s, exc, (c) => c.toLowerCase()) : s.toLowerCase();
}

// str.upper().
export function pyUpper(s) {
  const exc = TABLES.caseExceptions.upper;
  return hasException(s, exc) ? mapChars(s, exc, (c) => c.toUpperCase()) : s.toUpperCase();
}

// str.casefold(): full case folding, one character at a time (ß -> ss, ς -> σ).
export function pyCasefold(s) {
  return mapChars(s, TABLES.caseExceptions.casefold, (c) => c.toLowerCase());
}

// str.title(): a cased character after an uncased one gets title case, the others get lower case.
export function pyTitle(s) {
  let out = '';
  let previousIsCased = false;
  for (const ch of s) {
    if (previousIsCased) out += mapChars(ch, TABLES.caseExceptions.lower, (c) => c.toLowerCase());
    else out += mapChars(ch, TABLES.caseExceptions.title, (c) => c.toUpperCase());
    previousIsCased = pyCharIsCased(ch);
  }
  return out;
}

// str.capitalize(): first character in title case, the rest in lower case (Python 3.8+).
export function pyCapitalize(s) {
  const chars = Array.from(s);
  if (chars.length === 0) return '';
  return mapChars(chars[0], TABLES.caseExceptions.title, (c) => c.toUpperCase())
    + mapChars(chars.slice(1).join(''), TABLES.caseExceptions.lower, (c) => c.toLowerCase());
}

// ============ STRINGS ============

// len(s): Python counts code points, JS counts UTF-16 units.
export function pyLen(s) {
  let n = 0;
  for (const _ of s) n += 1;
  return n;
}

// Code point index of a UTF-16 index.
function codePointIndex(s, unitIndex) {
  return pyLen(s.slice(0, unitIndex));
}

// s[start:end] with code point indices and Python's negative and out-of-range rules.
export function pySlice(s, start = null, end = null) {
  const chars = Array.from(s);
  return pyListSlice(chars, start, end).join('');
}

// lst[start:end] with Python's negative and out-of-range rules (step 1).
export function pyListSlice(list, start = null, end = null) {
  const n = list.length;
  const norm = (v, dflt) => {
    if (v === null || v === undefined) return dflt;
    if (v < 0) return Math.max(0, n + v);
    return Math.min(v, n);
  };
  const a = norm(start, 0);
  const b = norm(end, n);
  return b > a ? list.slice(a, b) : [];
}

// Python whitespace test for strip() and split() without arguments.
const isPyWhitespace = (ch) => pyCharIsSpace(ch);

// str.strip(chars=None).
export function pyStrip(s, chars = null) {
  return pyRstrip(pyLstrip(s, chars), chars);
}

// str.lstrip(chars=None).
export function pyLstrip(s, chars = null) {
  const list = Array.from(s);
  const test = chars === null ? isPyWhitespace : (ch) => chars.includes(ch);
  let i = 0;
  while (i < list.length && test(list[i])) i += 1;
  return list.slice(i).join('');
}

// str.rstrip(chars=None).
export function pyRstrip(s, chars = null) {
  const list = Array.from(s);
  const test = chars === null ? isPyWhitespace : (ch) => chars.includes(ch);
  let j = list.length;
  while (j > 0 && test(list[j - 1])) j -= 1;
  return list.slice(0, j).join('');
}

// str.split(sep=None, maxsplit=-1).
export function pySplit(s, sep = null, maxsplit = -1) {
  if (sep === null) {
    // Runs of whitespace separate words; leading and trailing whitespace gives no empty strings.
    const out = [];
    const list = Array.from(s);
    let i = 0;
    const n = list.length;
    while (i < n) {
      while (i < n && isPyWhitespace(list[i])) i += 1;
      if (i >= n) break;
      if (maxsplit >= 0 && out.length === maxsplit) {
        // The rest of the string, without its trailing whitespace, is the last item.
        let j = n;
        while (j > i && isPyWhitespace(list[j - 1])) j -= 1;
        out.push(list.slice(i, j).join(''));
        return out;
      }
      const start = i;
      while (i < n && !isPyWhitespace(list[i])) i += 1;
      out.push(list.slice(start, i).join(''));
    }
    return out;
  }
  if (sep === '') throw new PyValueError('empty separator');
  if (maxsplit < 0) return s.split(sep);
  const out = [];
  let rest = s;
  while (out.length < maxsplit) {
    const at = rest.indexOf(sep);
    if (at === -1) break;
    out.push(rest.slice(0, at));
    rest = rest.slice(at + sep.length);
  }
  out.push(rest);
  return out;
}

// str.ljust(width, fill=" ") counted in code points.
export function pyLjust(s, width, fill = ' ') {
  const pad = width - pyLen(s);
  return pad > 0 ? s + fill.repeat(pad) : s;
}

// str.rjust(width, fill=" ").
export function pyRjust(s, width, fill = ' ') {
  const pad = width - pyLen(s);
  return pad > 0 ? fill.repeat(pad) + s : s;
}

// str.center(width, fill=" "): Python puts the odd extra space on the left when width is odd.
export function pyCenter(s, width, fill = ' ') {
  const marg = width - pyLen(s);
  if (marg <= 0) return s;
  const left = Math.floor(marg / 2) + (marg & width & 1);
  return fill.repeat(left) + s + fill.repeat(marg - left);
}

// Compare two strings by code point, as Python does (JS < compares UTF-16 units).
export function pyCompareStrings(a, b) {
  if (a === b) return 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    const ca = a.codePointAt(i);
    const cb = b.codePointAt(i);
    if (ca !== cb) return ca < cb ? -1 : 1;
    if (ca > 0xffff) i += 1;
  }
  return a.length < b.length ? -1 : a.length > b.length ? 1 : 0;
}

// ============ NUMBERS ============

// A Python float whose value is a whole number (JS cannot tell 2.0 from 2).
// Wrap such values with pyFloat() where Python output would print "2.0".
export class PyFloat {
  constructor(value) {
    this.value = Number(value);
  }

  valueOf() {
    return this.value;
  }

  toString() {
    return pyFloatRepr(this.value);
  }
}

// Mark a number as a Python float for printing and JSON.
export const pyFloat = (value) => new PyFloat(value instanceof PyFloat ? value.value : value);

// True for numbers that Python would hold as float.
export const isPyFloat = (value) => value instanceof PyFloat
  || (typeof value === 'number' && !Number.isInteger(value));

// repr(float): shortest round-trip digits, fixed notation for exponents -4..15, else 1e+16 style.
export function pyFloatRepr(x) {
  x = Number(x);
  if (Number.isNaN(x)) return 'nan';
  if (x === Infinity) return 'inf';
  if (x === -Infinity) return '-inf';
  if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0';
  const sign = x < 0 ? '-' : '';
  const [mantissa, expPart] = Math.abs(x).toExponential().split('e');
  const digits = mantissa.replace('.', '');
  const exp = parseInt(expPart, 10);
  if (exp >= -4 && exp < 16) {
    if (exp < 0) return `${sign}0.${'0'.repeat(-exp - 1)}${digits}`;
    if (digits.length <= exp + 1) return `${sign}${digits}${'0'.repeat(exp + 1 - digits.length)}.0`;
    return `${sign}${digits.slice(0, exp + 1)}.${digits.slice(exp + 1)}`;
  }
  const mant = digits.length > 1 ? `${digits[0]}.${digits.slice(1)}` : digits;
  const expSign = exp < 0 ? '-' : '+';
  return `${sign}${mant}e${expSign}${String(Math.abs(exp)).padStart(2, '0')}`;
}

// The exact decimal value of a finite double as { digits: BigInt, scale } (value = digits / 10^scale).
function exactDecimal(x) {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, Math.abs(x));
  const hi = view.getUint32(0);
  const lo = view.getUint32(4);
  const biased = (hi >>> 20) & 0x7ff;
  let mant = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  let e2;
  if (biased === 0) e2 = -1074;
  else {
    mant |= 1n << 52n;
    e2 = biased - 1075;
  }
  if (e2 >= 0) return { digits: mant << BigInt(e2), scale: 0 };
  return { digits: mant * 5n ** BigInt(-e2), scale: -e2 };
}

// Round the exact value of x to `places` decimals, half to even; returns a BigInt of x * 10^places.
function roundedScaled(x, places) {
  const { digits, scale } = exactDecimal(x);
  if (scale <= places) return digits * 10n ** BigInt(places - scale);
  const div = 10n ** BigInt(scale - places);
  let q = digits / div;
  const r = digits % div;
  const twice = r * 2n;
  if (twice > div || (twice === div && q % 2n === 1n)) q += 1n;
  return q;
}

// f"{x:.Nf}": Python rounds the exact binary value half to even (JS toFixed rounds ties up).
export function pyFixed(x, places) {
  x = Number(x);
  if (Number.isNaN(x)) return 'nan';
  if (!Number.isFinite(x)) return x > 0 ? 'inf' : '-inf';
  const negative = x < 0 || Object.is(x, -0);
  const q = roundedScaled(x, places).toString().padStart(places + 1, '0');
  const body = places > 0 ? `${q.slice(0, q.length - places)}.${q.slice(q.length - places)}` : q;
  return (negative ? '-' : '') + body;
}

// round(x) and round(x, n). Without n the result is an int; with n it is a float (wrap with pyFloat to print it).
export function pyRound(x, ndigits = null) {
  x = Number(x);
  if (ndigits === null) {
    if (!Number.isFinite(x)) throw new PyValueError('cannot convert float NaN to integer');
    const floor = Math.floor(x);
    const diff = x - floor;
    if (diff > 0.5) return floor + 1;
    if (diff < 0.5) return floor === 0 ? 0 : floor;
    return floor % 2 === 0 ? floor : floor + 1;
  }
  if (!Number.isFinite(x)) return x;
  if (ndigits >= 0) return Number(pyFixed(x, ndigits));
  const factor = 10 ** -ndigits;
  return pyRound(x / factor) * factor;
}

// a // b (floor division).
export const pyFloorDiv = (a, b) => {
  if (b === 0) throw new Error('ZeroDivisionError: integer division or modulo by zero');
  return Math.floor(a / b);
};

// a % b with the sign of b.
export const pyMod = (a, b) => {
  if (b === 0) throw new Error('ZeroDivisionError: integer division or modulo by zero');
  const r = a % b;
  return r !== 0 && (r < 0) !== (b < 0) ? r + b : r;
};

// int(text) for a base-10 string: allows surrounding whitespace, a sign, underscores between digits and Unicode digits.
export function pyInt(value) {
  if (typeof value === 'number') return Math.trunc(value);
  if (typeof value === 'boolean') return value ? 1 : 0;
  const text = String(value);
  const stripped = pyStrip(text);
  const match = /^([+-]?)((?:\p{Nd}_?)*\p{Nd})$/u.exec(stripped);
  if (!match || match[2].includes('__')) {
    throw new PyValueError(`invalid literal for int() with base 10: ${pyRepr(text)}`);
  }
  let digits = '';
  for (const ch of match[2].replace(/_/g, '')) {
    if (!pyCharIsDecimal(ch)) throw new PyValueError(`invalid literal for int() with base 10: ${pyRepr(text)}`);
    digits += String(decimalValue(ch));
  }
  const n = Number(digits);
  return match[1] === '-' ? -n : n;
}

// Digit value of a Unicode decimal digit (decimal digits come in runs of ten from 0 to 9).
function decimalValue(ch) {
  const cp = cpOf(ch);
  for (const [start, end] of rangesOf('decimal')) {
    if (cp >= start && cp <= end) return (cp - start) % 10;
  }
  return Number(ch);
}

// float(text): decimal, exponent, inf and nan spellings with surrounding whitespace.
export function pyParseFloat(value) {
  if (typeof value === 'number') return value;
  const text = String(value);
  // Python reads Unicode decimal digits (for example Arabic-Indic) as ASCII digits.
  const asciiDigits = text.replace(/\p{Nd}/gu, (ch) => (pyCharIsDecimal(ch) ? String(decimalValue(ch)) : ch));
  const stripped = pyStrip(asciiDigits).replace(/(\d)_(?=\d)/g, '$1');
  if (/^[+-]?(?:inf|infinity)$/i.test(stripped)) return stripped.startsWith('-') ? -Infinity : Infinity;
  if (/^[+-]?nan$/i.test(stripped)) return NaN;
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(stripped)) return Number(stripped);
  throw new PyValueError(`could not convert string to float: ${pyRepr(text)}`);
}

// statistics.median for numbers.
export function pyMedian(values) {
  const data = [...values].sort((a, b) => a - b);
  const n = data.length;
  if (n === 0) throw new Error('StatisticsError: no median for empty data');
  if (n % 2 === 1) return data[(n - 1) / 2];
  const i = n / 2;
  return pyFloat((data[i - 1] + data[i]) / 2);
}

// ============ STR AND REPR ============

// str(value) for the value kinds the scripts print.
export function pyStr(value) {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return 'None';
  if (value === true) return 'True';
  if (value === false) return 'False';
  if (value instanceof PyFloat) return pyFloatRepr(value.value);
  if (typeof value === 'number') return Number.isInteger(value) ? intToString(value) : pyFloatRepr(value);
  if (typeof value === 'bigint') return value.toString();
  return pyRepr(value);
}

// Integers without JS's exponent form for big values.
function intToString(n) {
  if (Math.abs(n) < 1e21) return String(n);
  return BigInt(n).toString();
}

// repr(value): strings in quotes with Python escapes, lists, tuples (arrays), dicts (objects or Maps), sets.
export function pyRepr(value) {
  if (typeof value === 'string') return reprString(value);
  if (Array.isArray(value)) return `[${value.map(pyRepr).join(', ')}]`;
  if (value instanceof Set) return value.size === 0 ? 'set()' : `{${[...value].map(pyRepr).join(', ')}}`;
  if (value instanceof Map) return `{${[...value].map(([k, v]) => `${pyRepr(k)}: ${pyRepr(v)}`).join(', ')}}`;
  if (value instanceof PyFloat || typeof value !== 'object' || value === null) return pyStr(value);
  return `{${Object.entries(value).map(([k, v]) => `${pyRepr(k)}: ${pyRepr(v)}`).join(', ')}}`;
}

// repr() of a str.
function reprString(s) {
  const quote = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = quote;
  for (const ch of s) {
    const cp = cpOf(ch);
    if (ch === quote || ch === '\\') out += `\\${ch}`;
    else if (ch === '\t') out += '\\t';
    else if (ch === '\n') out += '\\n';
    else if (ch === '\r') out += '\\r';
    else if (cp < 0x20 || cp === 0x7f) out += `\\x${cp.toString(16).padStart(2, '0')}`;
    else if (cp < 0x7f) out += ch;
    else if (pyCharIsPrintable(ch)) out += ch;
    else if (cp <= 0xff) out += `\\x${cp.toString(16).padStart(2, '0')}`;
    else if (cp <= 0xffff) out += `\\u${cp.toString(16).padStart(4, '0')}`;
    else out += `\\U${cp.toString(16).padStart(8, '0')}`;
  }
  return out + quote;
}

// ============ SORTING ============

// Python ordering for numbers, strings, booleans and arrays (tuples compare item by item).
export function pyCmp(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i += 1) {
      const c = pyCmp(a[i], b[i]);
      if (c !== 0) return c;
    }
    return a.length - b.length < 0 ? -1 : a.length > b.length ? 1 : 0;
  }
  if (typeof a === 'string' && typeof b === 'string') return pyCompareStrings(a, b);
  const x = Number(a);
  const y = Number(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

// sorted(items, key=..., reverse=...): stable, and reverse keeps equal items in their first order.
export function pySorted(items, key = null, reverse = false) {
  const keyed = Array.from(items, (item, index) => ({ item, index, k: key ? key(item) : item }));
  keyed.sort((p, q) => {
    const c = reverse ? pyCmp(q.k, p.k) : pyCmp(p.k, q.k);
    return c !== 0 ? c : p.index - q.index;
  });
  return keyed.map((entry) => entry.item);
}

// max(items, key=...): the first item with the largest key.
export function pyMax(items, key = null) {
  let best;
  let bestKey;
  let first = true;
  for (const item of items) {
    const k = key ? key(item) : item;
    if (first || pyCmp(k, bestKey) > 0) {
      best = item;
      bestKey = k;
      first = false;
    }
  }
  if (first) throw new PyValueError('max() arg is an empty sequence');
  return best;
}

// min(items, key=...): the first item with the smallest key.
export function pyMin(items, key = null) {
  let best;
  let bestKey;
  let first = true;
  for (const item of items) {
    const k = key ? key(item) : item;
    if (first || pyCmp(k, bestKey) < 0) {
      best = item;
      bestKey = k;
      first = false;
    }
  }
  if (first) throw new PyValueError('min() arg is an empty sequence');
  return best;
}

// Python truthiness: empty strings, lists, dicts, sets and maps are false, as are 0 and None.
export function pyTruthy(value) {
  if (value === null || value === undefined || value === false) return false;
  if (typeof value === 'number') return value !== 0;
  if (value instanceof PyFloat) return value.value !== 0;
  if (typeof value === 'string' || Array.isArray(value)) return value.length > 0;
  if (value instanceof Map || value instanceof Set) return value.size > 0;
  if (typeof value === 'object') return Object.keys(value).length > 0;
  return Boolean(value);
}

// ============ JSON ============

// json.dumps(obj, indent=None, ensure_ascii=True, sort_keys=False, separators=None).
// Integral JS numbers print as ints; wrap whole-number floats with pyFloat() to get "2.0".
export function pyJsonDumps(obj, { indent = null, ensureAscii = true, sortKeys = false, separators = null } = {}) {
  const [itemSep, keySep] = separators ?? (indent === null ? [', ', ': '] : [',', ': ']);
  const indentStr = indent === null ? null : (typeof indent === 'string' ? indent : ' '.repeat(indent));
  const encodeString = ensureAscii ? encodeAsciiString : encodeUnicodeString;

  const encode = (value, level) => {
    if (value === null) return 'null';
    if (value === true) return 'true';
    if (value === false) return 'false';
    if (typeof value === 'string') return encodeString(value);
    if (value instanceof PyFloat) return jsonFloat(value.value);
    if (typeof value === 'number') return Number.isInteger(value) ? intToString(value) : jsonFloat(value);
    if (typeof value === 'bigint') return value.toString();
    let entries;
    let open;
    let close;
    if (Array.isArray(value)) {
      if (value.length === 0) return '[]';
      entries = value.map((item) => (next) => encode(item, next));
      open = '[';
      close = ']';
    } else if (value instanceof Map || (typeof value === 'object' && !(value instanceof Set))) {
      let pairs = value instanceof Map ? [...value.entries()] : Object.entries(value);
      if (pairs.length === 0) return '{}';
      pairs = pairs.map(([k, v]) => [jsonKey(k), v]);
      if (sortKeys) pairs = pySorted(pairs, (pair) => pair[0]);
      entries = pairs.map(([k, v]) => (next) => `${encodeString(k)}${keySep}${encode(v, next)}`);
      open = '{';
      close = '}';
    } else {
      throw new TypeError(`Object of type ${value?.constructor?.name ?? typeof value} is not JSON serializable`);
    }
    if (indentStr === null) return open + entries.map((f) => f(level)).join(itemSep) + close;
    const inner = '\n' + indentStr.repeat(level + 1);
    return open + inner + entries.map((f) => f(level + 1)).join(itemSep + inner) + '\n' + indentStr.repeat(level) + close;
  };
  return encode(obj, 0);
}

// Dict keys as json.dumps writes them.
function jsonKey(k) {
  if (typeof k === 'string') return k;
  if (k === null) return 'null';
  if (k === true) return 'true';
  if (k === false) return 'false';
  if (typeof k === 'number' || k instanceof PyFloat) return pyStr(k);
  throw new TypeError(`keys must be str, int, float, bool or None, not ${typeof k}`);
}

// Float text in JSON: repr(), with NaN and Infinity spelled as JavaScript does.
function jsonFloat(x) {
  if (Number.isNaN(x)) return 'NaN';
  if (x === Infinity) return 'Infinity';
  if (x === -Infinity) return '-Infinity';
  return pyFloatRepr(x);
}

// JSON string escapes shared by both encoders.
const JSON_ESCAPES = { '\\': '\\\\', '"': '\\"', '\b': '\\b', '\f': '\\f', '\n': '\\n', '\r': '\\r', '\t': '\\t' };

// ensure_ascii=True: every non-ASCII character becomes \uXXXX (surrogate pairs above U+FFFF).
function encodeAsciiString(s) {
  let out = '"';
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    const code = s.charCodeAt(i);
    if (JSON_ESCAPES[ch]) out += JSON_ESCAPES[ch];
    else if (code < 0x20 || code > 0x7e) out += `\\u${code.toString(16).padStart(4, '0')}`;
    else out += ch;
  }
  return out + '"';
}

// ensure_ascii=False: only quotes, backslashes and control characters are escaped.
function encodeUnicodeString(s) {
  let out = '"';
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    const code = s.charCodeAt(i);
    if (JSON_ESCAPES[ch]) out += JSON_ESCAPES[ch];
    else if (code < 0x20) out += `\\u${code.toString(16).padStart(4, '0')}`;
    else out += ch;
  }
  return out + '"';
}

// json.loads(text, object_pairs_hook=None), following CPython's C scanner and its error messages.
// Objects come back as plain JS objects (or the hook's result); numbers as JS numbers.
// parseFloat (like Python's parse_float) gets the text of each number with a fraction or exponent.
export function pyJsonLoads(text, { objectPairsHook = null, parseFloat: parseFloatHook = null } = {}) {
  const s = String(text);
  if (s.startsWith('﻿')) throw new PyJSONDecodeError('Unexpected UTF-8 BOM (decode using utf-8-sig)', s, 0);
  const isWs = (c) => c === ' ' || c === '\t' || c === '\n' || c === '\r';
  const len = s.length;
  const skipWs = (i) => {
    while (i < len && isWs(s[i])) i += 1;
    return i;
  };
  // StopIteration(idx) in CPython: no value starts at idx.
  class StopAt {
    constructor(idx) {
      this.idx = idx;
    }
  }

  const scanString = (end) => {
    const begin = end - 1;
    let out = '';
    for (;;) {
      let next = end;
      let c = '';
      for (; next < len; next += 1) {
        c = s[next];
        if (c === '"' || c === '\\') break;
        if (c.charCodeAt(0) <= 0x1f) throw new PyJSONDecodeError('Invalid control character at', s, next);
      }
      if (!(c === '"' || c === '\\') || next >= len) throw new PyJSONDecodeError('Unterminated string starting at', s, begin);
      out += s.slice(end, next);
      next += 1;
      if (c === '"') return [out, next];
      if (next === len) throw new PyJSONDecodeError('Unterminated string starting at', s, begin);
      c = s[next];
      if (c !== 'u') {
        end = next + 1;
        const simple = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' }[c];
        if (simple === undefined) throw new PyJSONDecodeError('Invalid \\escape', s, end - 2);
        out += simple;
        continue;
      }
      next += 1;
      end = next + 4;
      if (end >= len) throw new PyJSONDecodeError('Invalid \\uXXXX escape', s, next - 1);
      const hex4 = (from) => {
        const chunk = s.slice(from, from + 4);
        if (!/^[0-9a-fA-F]{4}$/.test(chunk)) return null;
        return parseInt(chunk, 16);
      };
      let code = hex4(next);
      if (code === null) throw new PyJSONDecodeError('Invalid \\uXXXX escape', s, end - 5);
      next = end;
      if (code >= 0xd800 && code <= 0xdbff && end + 6 < len && s[next] === '\\' && s[next + 1] === 'u') {
        const low = hex4(next + 2);
        if (low === null) throw new PyJSONDecodeError('Invalid \\uXXXX escape', s, end + 6 - 5);
        if (low >= 0xdc00 && low <= 0xdfff) {
          code = 0x10000 + (((code - 0xd800) << 10) | (low - 0xdc00));
          end += 6;
        }
      }
      out += String.fromCodePoint(code);
    }
  };

  const matchNumber = (start) => {
    let idx = start;
    const endIdx = len - 1;
    if (s[idx] === '-') {
      idx += 1;
      if (idx > endIdx) throw new StopAt(start);
    }
    const isDigit = (c) => c >= '0' && c <= '9';
    if (s[idx] >= '1' && s[idx] <= '9') {
      idx += 1;
      while (idx <= endIdx && isDigit(s[idx])) idx += 1;
    } else if (s[idx] === '0') idx += 1;
    else throw new StopAt(start);
    if (idx < endIdx && s[idx] === '.' && isDigit(s[idx + 1])) {
      idx += 2;
      while (idx <= endIdx && isDigit(s[idx])) idx += 1;
    }
    if (idx < endIdx && (s[idx] === 'e' || s[idx] === 'E')) {
      const eStart = idx;
      idx += 1;
      if (idx < endIdx && (s[idx] === '-' || s[idx] === '+')) idx += 1;
      while (idx <= endIdx && isDigit(s[idx])) idx += 1;
      if (!isDigit(s[idx - 1])) idx = eStart;
    }
    const numText = s.slice(start, idx);
    return [parseFloatHook && /[.eE]/.test(numText) ? parseFloatHook(numText) : Number(numText), idx];
  };

  const parseObject = (idx) => {
    const pairs = [];
    const endIdx = len - 1;
    idx = skipWs(idx);
    if (idx > endIdx || s[idx] !== '}') {
      for (;;) {
        if (idx > endIdx || s[idx] !== '"') throw new PyJSONDecodeError('Expecting property name enclosed in double quotes', s, idx);
        const [key, afterKey] = scanString(idx + 1);
        idx = skipWs(afterKey);
        if (idx > endIdx || s[idx] !== ':') throw new PyJSONDecodeError("Expecting ':' delimiter", s, idx);
        idx = skipWs(idx + 1);
        const [value, afterValue] = scanOnce(idx);
        pairs.push([key, value]);
        idx = skipWs(afterValue);
        if (idx <= endIdx && s[idx] === '}') break;
        if (idx > endIdx || s[idx] !== ',') throw new PyJSONDecodeError("Expecting ',' delimiter", s, idx);
        idx = skipWs(idx + 1);
      }
    }
    if (objectPairsHook) return [objectPairsHook(pairs), idx + 1];
    const result = {};
    for (const [k, v] of pairs) result[k] = v;
    return [result, idx + 1];
  };

  const parseArray = (idx) => {
    const values = [];
    const endIdx = len - 1;
    idx = skipWs(idx);
    if (idx > endIdx || s[idx] !== ']') {
      for (;;) {
        const [value, after] = scanOnce(idx);
        values.push(value);
        idx = skipWs(after);
        if (idx <= endIdx && s[idx] === ']') break;
        if (idx > endIdx || s[idx] !== ',') throw new PyJSONDecodeError("Expecting ',' delimiter", s, idx);
        idx = skipWs(idx + 1);
      }
    }
    if (idx > endIdx || s[idx] !== ']') throw new PyJSONDecodeError('Expecting value', s, endIdx);
    return [values, idx + 1];
  };

  const scanOnce = (idx) => {
    if (idx >= len) throw new StopAt(idx);
    const c = s[idx];
    if (c === '"') return scanString(idx + 1);
    if (c === '{') return parseObject(idx + 1);
    if (c === '[') return parseArray(idx + 1);
    if (c === 'n' && s.startsWith('null', idx)) return [null, idx + 4];
    if (c === 't' && s.startsWith('true', idx)) return [true, idx + 4];
    if (c === 'f' && s.startsWith('false', idx)) return [false, idx + 5];
    if (c === 'N' && s.startsWith('NaN', idx)) return [NaN, idx + 3];
    if (c === 'I' && s.startsWith('Infinity', idx)) return [Infinity, idx + 8];
    if (c === '-' && s.startsWith('-Infinity', idx)) return [-Infinity, idx + 9];
    return matchNumber(idx);
  };

  let value;
  let end;
  try {
    [value, end] = scanOnce(skipWs(0));
  } catch (error) {
    if (error instanceof StopAt) throw new PyJSONDecodeError('Expecting value', s, error.idx);
    throw error;
  }
  end = skipWs(end);
  if (end !== len) throw new PyJSONDecodeError('Extra data', s, end);
  return value;
}

// ============ FILES AND CSV ============

// Path.read_text(encoding="utf-8") and open(..., encoding="utf-8"): strict UTF-8, BOM kept,
// universal newlines (\r\n and \r become \n).
export function pyReadText(filepath) {
  const bytes = readFileSync(filepath);
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new PyUnicodeDecodeError(pyUtf8DecodeError(bytes).message);
  }
  return text.replace(/\r\n?/g, '\n');
}

// One pass of CPython's UTF-8 decoder over data: { consumed } or { error: { start, end, reason } }.
// When final is false an incomplete sequence at the end is left over, as the incremental decoder does.
function utf8Scan(data, final) {
  const isCont = (b) => b >= 0x80 && b <= 0xbf;
  const to = data.length;
  let i = 0;
  while (i < to) {
    const ch = data[i];
    if (ch < 0x80) {
      i += 1;
      continue;
    }
    const avail = to - i;
    // bad: 1 = invalid start byte, 2..4 = invalid continuation byte covering bad - 1 bytes.
    let bad = 0;
    let incomplete = false;
    if (ch < 0xe0) {
      if (ch < 0xc2) bad = 1;
      else if (avail < 2) incomplete = true;
      else if (!isCont(data[i + 1])) bad = 2;
      else {
        i += 2;
        continue;
      }
    } else if (ch < 0xf0) {
      const c2 = data[i + 1];
      const badSecond = (c) => !isCont(c) || (ch === 0xe0 && c < 0xa0) || (ch === 0xed && c >= 0xa0);
      if (avail < 3) {
        if (avail >= 2 && badSecond(c2)) bad = 2;
        else incomplete = true;
      } else if (badSecond(c2)) bad = 2;
      else if (!isCont(data[i + 2])) bad = 3;
      else {
        i += 3;
        continue;
      }
    } else if (ch < 0xf5) {
      const c2 = data[i + 1];
      const badSecond = (c) => !isCont(c) || (ch === 0xf0 && c < 0x90) || (ch === 0xf4 && c >= 0x90);
      if (avail < 4) {
        if (avail >= 2 && badSecond(c2)) bad = 2;
        else if (avail >= 3 && !isCont(data[i + 2])) bad = 3;
        else incomplete = true;
      } else if (badSecond(c2)) bad = 2;
      else if (!isCont(data[i + 2])) bad = 3;
      else if (!isCont(data[i + 3])) bad = 4;
      else {
        i += 4;
        continue;
      }
    } else bad = 1;
    if (incomplete) {
      if (!final) return { consumed: i };
      return { error: { start: i, end: to, reason: 'unexpected end of data' } };
    }
    // A truncated surrogate (\xED\xA0-\xBF) at the end waits for more data in incremental mode.
    if (bad === 2 && !final && ch === 0xed && avail === 2 && data[i + 1] >= 0xa0 && data[i + 1] <= 0xbf) return { consumed: i };
    if (bad === 1) return { error: { start: i, end: i + 1, reason: 'invalid start byte' } };
    return { error: { start: i, end: i + bad - 1, reason: 'invalid continuation byte' } };
  }
  return { consumed: to };
}

// Where CPython fails to decode bytes as UTF-8: { message, call } or null. message is str(UnicodeDecodeError).
// chunked follows TextIOWrapper reading a file line by line (8192-byte reads, positions inside each read);
// otherwise the whole file is decoded at once, as read() and Path.read_text() do. call is the failing read.
export function pyUtf8DecodeError(bytes, chunked = false) {
  const describe = (data, { start, end, reason }) => (end === start + 1
    ? `'utf-8' codec can't decode byte 0x${data[start].toString(16).padStart(2, '0')} in position ${start}: ${reason}`
    : `'utf-8' codec can't decode bytes in position ${start}-${end - 1}: ${reason}`);
  if (!chunked) {
    const result = utf8Scan(bytes, true);
    return result.error ? { message: describe(bytes, result.error), call: 0 } : null;
  }
  let pending = Buffer.alloc(0);
  for (let offset = 0, call = 0; ; call += 1) {
    const chunk = bytes.subarray(offset, offset + 8192);
    offset += chunk.length;
    const final = chunk.length === 0;
    const data = Buffer.concat([pending, chunk]);
    const result = utf8Scan(data, final);
    if (result.error) return { message: describe(data, result.error), call };
    pending = data.subarray(result.consumed);
    if (final) return null;
  }
}

// open(path, encoding="utf-8") read line by line for the csv module: the text with universal newlines.
// On invalid UTF-8, the lines Python reads before the failing read are parsed first, so a csv.Error
// in them is thrown in place of the UnicodeDecodeError, as in Python.
export function pyReadCsvText(filepath) {
  const bytes = readFileSync(filepath);
  const failure = pyUtf8DecodeError(bytes, true);
  if (!failure) return new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes).replace(/\r\n?/g, '\n');
  let prefix = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes.subarray(0, Math.min(failure.call * 8192, bytes.length)));
  // A final \r waits for the next read (it may start \r\n).
  if (prefix.endsWith('\r')) prefix = prefix.slice(0, -1);
  prefix = prefix.replace(/\r\n?/g, '\n');
  pyCsvRows(prefix.slice(0, prefix.lastIndexOf('\n') + 1));
  throw new PyUnicodeDecodeError(failure.message);
}

// str(OSError) for a Node fs error: "[Errno 2] No such file or directory: 'path'" (macOS errno values).
const OS_ERRORS = {
  EPERM: [1, 'Operation not permitted'], ENOENT: [2, 'No such file or directory'], EIO: [5, 'Input/output error'],
  EACCES: [13, 'Permission denied'], EBUSY: [16, 'Resource busy'], EEXIST: [17, 'File exists'],
  EXDEV: [18, 'Cross-device link'], ENOTDIR: [20, 'Not a directory'], EISDIR: [21, 'Is a directory'],
  EINVAL: [22, 'Invalid argument'], EMFILE: [24, 'Too many open files'], ENOSPC: [28, 'No space left on device'],
  EROFS: [30, 'Read-only file system'], EAGAIN: [35, 'Resource temporarily unavailable'],
  ELOOP: [62, 'Too many levels of symbolic links'], ENAMETOOLONG: [63, 'File name too long'],
  ENOTEMPTY: [66, 'Directory not empty'],
};
export function pyOsErrorText(error, filename = error?.path, filename2 = error?.dest) {
  const [errno, strerror] = OS_ERRORS[error?.code] ?? [-(error?.errno ?? 0), error?.message ?? ''];
  let text = `[Errno ${errno}] ${strerror}`;
  if (filename !== undefined && filename !== null) {
    text += `: ${pyRepr(String(filename))}`;
    if (filename2 !== undefined && filename2 !== null) text += ` -> ${pyRepr(String(filename2))}`;
  }
  return text;
}

// True for an error Python would raise as OSError (a Node system error with an errno code).
export const pyIsOsError = (error) => Boolean(error && typeof error.code === 'string' && typeof error.syscall === 'string');

// Python csv field size limit.
const CSV_FIELD_LIMIT = 131072;

// csv.reader over already-read text, excel dialect, as CPython's C reader parses it.
// Returns an array of rows; each row is an array of strings. Empty lines give [] rows.
export function pyCsvRows(text) {
  const lines = text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const rows = [];
  const START_RECORD = 0;
  const START_FIELD = 1;
  const IN_FIELD = 2;
  const IN_QUOTED_FIELD = 3;
  const QUOTE_IN_QUOTED_FIELD = 4;
  const EAT_CRNL = 5;
  let state = START_RECORD;
  let fields = [];
  let field = '';
  let fieldLen = 0;
  const save = () => {
    fields.push(field);
    field = '';
    fieldLen = 0;
  };
  const add = (c) => {
    if (fieldLen >= CSV_FIELD_LIMIT) throw new PyCsvError(`field larger than field limit (${CSV_FIELD_LIMIT})`);
    field += c;
    fieldLen += 1;
  };
  // EOL is the end-of-line marker CPython feeds after each line.
  const EOL = null;
  const processChar = (c) => {
    switch (state) {
      case START_RECORD:
        if (c === EOL) return;
        if (c === '\n' || c === '\r') {
          state = EAT_CRNL;
          return;
        }
        state = START_FIELD;
      // falls through
      case START_FIELD:
        if (c === '\n' || c === '\r' || c === EOL) {
          save();
          state = c === EOL ? START_RECORD : EAT_CRNL;
        } else if (c === '"') state = IN_QUOTED_FIELD;
        else if (c === ',') save();
        else {
          add(c);
          state = IN_FIELD;
        }
        return;
      case IN_FIELD:
        if (c === '\n' || c === '\r' || c === EOL) {
          save();
          state = c === EOL ? START_RECORD : EAT_CRNL;
        } else if (c === ',') {
          save();
          state = START_FIELD;
        } else add(c);
        return;
      case IN_QUOTED_FIELD:
        if (c === EOL) return;
        if (c === '"') state = QUOTE_IN_QUOTED_FIELD;
        else add(c);
        return;
      case QUOTE_IN_QUOTED_FIELD:
        if (c === '"') {
          add(c);
          state = IN_QUOTED_FIELD;
        } else if (c === ',') {
          save();
          state = START_FIELD;
        } else if (c === '\n' || c === '\r' || c === EOL) {
          save();
          state = c === EOL ? START_RECORD : EAT_CRNL;
        } else {
          add(c);
          state = IN_FIELD;
        }
        return;
      case EAT_CRNL:
        if (c === '\n' || c === '\r') return;
        if (c === EOL) {
          state = START_RECORD;
          return;
        }
        throw new PyCsvError('new-line character seen in unquoted field - do you need to open the file in universal-newline mode?');
      default:
    }
  };
  let lineIndex = 0;
  while (lineIndex < lines.length || state !== START_RECORD) {
    if (lineIndex >= lines.length) {
      // End of input in the middle of a record.
      if (fieldLen !== 0 || state === IN_QUOTED_FIELD) {
        save();
        rows.push(fields);
      }
      return rows;
    }
    const line = lines[lineIndex];
    lineIndex += 1;
    for (const c of line) {
      if (c === '\0') throw new PyCsvError('line contains NUL');
      processChar(c);
    }
    processChar(EOL);
    if (state === START_RECORD) {
      rows.push(fields);
      fields = [];
    }
  }
  return rows;
}

// list(csv.DictReader(file)): header from the first row, blank rows skipped,
// missing values are null (restval None) and extra values go under the key "null" (restkey None).
export function pyCsvDictRows(text) {
  const rows = pyCsvRows(text);
  if (rows.length === 0) return [];
  const header = rows[0];
  const out = [];
  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (row.length === 0) continue;
    const record = {};
    header.forEach((name, index) => {
      record[name] = index < row.length ? row[index] : null;
    });
    if (row.length > header.length) record.null = row.slice(header.length);
    out.push(record);
  }
  return out;
}

// Read a CSV file the way the Python scripts do: list(csv.DictReader(open(path, encoding="utf-8"))).
export function pyReadCsvDicts(filepath) {
  return pyCsvDictRows(pyReadCsvText(filepath));
}

// ============ PATHS, TIME, OUTPUT ============

// str(Path(a) / b / c) on POSIX: an absolute part restarts the path, "." and empty parts drop out.
export function pyPath(...parts) {
  let root = '';
  let segments = [];
  for (const raw of parts.map(String)) {
    if (raw.startsWith('/')) {
      root = raw.startsWith('//') && !raw.startsWith('///') ? '//' : '/';
      segments = [];
    }
    for (const segment of raw.split('/')) {
      if (segment !== '' && segment !== '.') segments.push(segment);
    }
  }
  const body = segments.join('/');
  if (root) return root + body;
  return body || '.';
}

// Path(p).name, .parent and .suffix.
export const pyPathName = (p) => {
  const s = pyPath(p);
  return s === '/' || s === '.' ? '' : posixPath.basename(s);
};
export const pyPathParent = (p) => {
  const s = pyPath(p);
  const parent = posixPath.dirname(s);
  return parent === '' ? '.' : parent;
};

// datetime.now().strftime("%Y-%m-%d %H:%M:%S") in local time.
export function pyNowStamp(date = new Date()) {
  const two = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`;
}

// date.today().isoformat() in local time.
export function pyTodayIso(date = new Date()) {
  const two = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

// Write all of a string to a file descriptor, waiting when a pipe is full.
function writeAll(fd, text) {
  const buffer = Buffer.from(text, 'utf8');
  let offset = 0;
  while (offset < buffer.length) {
    try {
      offset += writeSync(fd, buffer, offset);
    } catch (error) {
      if (error.code !== 'EAGAIN') throw error;
    }
  }
}

// print(*values, sep=" ", end="\n", file=sys.stdout); pass { file: "stderr" } for sys.stderr.
export function pyPrint(...args) {
  let options = {};
  const last = args[args.length - 1];
  if (last && typeof last === 'object' && last.__pyPrintOptions) options = args.pop();
  const { sep = ' ', end = '\n', file = 'stdout' } = options;
  writeAll(file === 'stderr' ? 2 : 1, args.map(pyStr).join(sep) + end);
}

// Options object for pyPrint: pyPrint("x", printOpts({ file: "stderr" })).
export const printOpts = (options) => ({ ...options, __pyPrintOptions: true });

// Run a script's main function; PySystemExit sets the exit code, other errors print a Python-style traceback line.
export function runMain(main) {
  try {
    const result = main();
    if (result && typeof result.then === 'function') {
      result.then(() => {}, handleExit);
    }
  } catch (error) {
    handleExit(error);
  }
}

// Turn SystemExit into an exit code; anything else is an uncaught error (exit code 1).
function handleExit(error) {
  if (error instanceof PySystemExit) {
    const { code } = error;
    if (code === null || code === undefined) process.exitCode = 0;
    else if (typeof code === 'number') process.exitCode = code;
    else {
      writeAll(2, `${pyStr(code)}\n`);
      process.exitCode = 1;
    }
    return;
  }
  writeAll(2, `Traceback (most recent call last):\n${error?.name ?? 'Error'}: ${error?.message ?? error}\n`);
  process.exitCode = 1;
}

// ============ HTML ============

// html.escape(s, quote=True).
export function pyHtmlEscape(s, quote = true) {
  let out = String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  if (quote) out = out.replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
  return out;
}

// ============ DIFFLIB ============

// difflib.SequenceMatcher(None, a, b) for strings, with the same matching blocks and ratio().
export class SequenceMatcher {
  constructor(isjunk = null, a = '', b = '', autojunk = true) {
    if (isjunk !== null) throw new Error('isjunk is not supported in this port');
    this.autojunk = autojunk;
    this.a = Array.from(a);
    this.b = Array.from(b);
    this.chainB();
  }

  chainB() {
    const b2j = new Map();
    this.b.forEach((elt, i) => {
      if (!b2j.has(elt)) b2j.set(elt, []);
      b2j.get(elt).push(i);
    });
    const n = this.b.length;
    if (this.autojunk && n >= 200) {
      const ntest = Math.floor(n / 100) + 1;
      for (const [elt, idxs] of [...b2j]) if (idxs.length > ntest) b2j.delete(elt);
    }
    this.b2j = b2j;
  }

  findLongestMatch(alo, ahi, blo, bhi) {
    const { a, b, b2j } = this;
    let besti = alo;
    let bestj = blo;
    let bestsize = 0;
    let j2len = new Map();
    for (let i = alo; i < ahi; i += 1) {
      const newj2len = new Map();
      for (const j of b2j.get(a[i]) ?? []) {
        if (j < blo) continue;
        if (j >= bhi) break;
        const k = (j2len.get(j - 1) ?? 0) + 1;
        newj2len.set(j, k);
        if (k > bestsize) {
          besti = i - k + 1;
          bestj = j - k + 1;
          bestsize = k;
        }
      }
      j2len = newj2len;
    }
    // No junk set: extend with equal neighbours on both sides.
    while (besti > alo && bestj > blo && a[besti - 1] === b[bestj - 1]) {
      besti -= 1;
      bestj -= 1;
      bestsize += 1;
    }
    while (besti + bestsize < ahi && bestj + bestsize < bhi && a[besti + bestsize] === b[bestj + bestsize]) {
      bestsize += 1;
    }
    return [besti, bestj, bestsize];
  }

  getMatchingBlocks() {
    const la = this.a.length;
    const lb = this.b.length;
    const queue = [[0, la, 0, lb]];
    const blocks = [];
    while (queue.length) {
      const [alo, ahi, blo, bhi] = queue.pop();
      const x = this.findLongestMatch(alo, ahi, blo, bhi);
      const [i, j, k] = x;
      if (k) {
        blocks.push(x);
        if (alo < i && blo < j) queue.push([alo, i, blo, j]);
        if (i + k < ahi && j + k < bhi) queue.push([i + k, ahi, j + k, bhi]);
      }
    }
    blocks.sort(pyCmp);
    let i1 = 0;
    let j1 = 0;
    let k1 = 0;
    const nonAdjacent = [];
    for (const [i2, j2, k2] of blocks) {
      if (i1 + k1 === i2 && j1 + k1 === j2) k1 += k2;
      else {
        if (k1) nonAdjacent.push([i1, j1, k1]);
        [i1, j1, k1] = [i2, j2, k2];
      }
    }
    if (k1) nonAdjacent.push([i1, j1, k1]);
    nonAdjacent.push([la, lb, 0]);
    return nonAdjacent;
  }

  ratio() {
    const matches = this.getMatchingBlocks().reduce((sum, block) => sum + block[2], 0);
    const length = this.a.length + this.b.length;
    return length ? (2.0 * matches) / length : 1.0;
  }
}

// ============ REGULAR EXPRESSIONS ============

// Python's re module on top of JS RegExp (v flag). Patterns are written in Python syntax and translated:
// \w \s \d \b use Python 3.9's Unicode tables, $ also matches before a final \n, . does not match \n only,
// (?P<name>...) becomes (?<name>...). Positions in match objects are UTF-16 indices.

// Code point ranges as a v-mode class body.
const rangeBody = (encoded) => encoded.split(',').map((part) => {
  const [a, b] = part.split('-');
  return b === undefined ? `\\u{${a}}` : `\\u{${a}}-\\u{${b}}`;
}).join('');

let regexClasses = null;

// Class strings for \w \W \s \S \d \D, built on first use.
function classes() {
  if (!regexClasses) {
    const word = `[[\\p{L}\\p{N}_]--[${rangeBody(TABLES.regexExtra.word_extra)}]]`;
    const space = `[${rangeBody(TABLES.ranges.space)}]`;
    const digit = `[\\p{Nd}--[${rangeBody(TABLES.regexExtra.decimal_extra)}]]`;
    regexClasses = {
      w: word, W: `[^${word}]`, s: space, S: `[^${space}]`, d: digit, D: `[^${digit}]`,
    };
  }
  return regexClasses;
}

// Characters that need a backslash inside a v-mode class.
const V_CLASS_ESCAPE = new Set('&!#%,:;<=>@`~()[]{}/-|^$.*+?\\'.split(''));
// Characters that need a backslash outside a class.
const V_SYNTAX = new Set('^$\\.*+?()[]{}|/'.split(''));

// One literal character for the translated pattern.
function literal(ch, inClass) {
  if (inClass ? V_CLASS_ESCAPE.has(ch) : V_SYNTAX.has(ch)) return `\\${ch}`;
  return ch;
}

// The letters Python's IGNORECASE treats as one: i, I, dotless ı (U+0131) and dotted İ (U+0130).
const TURKIC_I = 'iIıİ';

// Code point of one translated class character such as "a", "\\-", "\\n", "\\x07" or "\\u{69}".
function classPieceCodePoint(piece) {
  const named = { '\\n': 10, '\\t': 9, '\\r': 13, '\\f': 12, '\\v': 11, '\\x08': 8, '\\x07': 7 }[piece];
  if (named !== undefined) return named;
  const hex = /^\\u\{([0-9a-fA-F]+)\}$/.exec(piece);
  if (hex) return parseInt(hex[1], 16);
  return piece.codePointAt(piece[0] === '\\' && piece.length > 1 ? 1 : 0);
}

// Translate a Python pattern to JS source; returns { source, flags }.
function translatePattern(pattern, flagText) {
  const flags = new Set(flagText.split(''));
  let i = 0;
  const p = pattern;
  const n = p.length;
  // Leading global inline flags such as (?i).
  while (p.startsWith('(?', i)) {
    const m = /^\(\?([aiLmsux]+)\)/.exec(p.slice(i));
    if (!m) break;
    for (const f of m[1]) flags.add(f);
    i += m[0].length;
  }
  const verbose = flags.has('x');
  const dotall = flags.has('s');
  const multiline = flags.has('m');
  // Python's Unicode IGNORECASE lets i, I, dotless ı and dotted İ match each other; JS case folding does not.
  const turkicI = flags.has('i') && !flags.has('a');
  const cls = classes();
  const wordBoundary = `(?:(?<=${cls.w})(?!${cls.w})|(?<!${cls.w})(?=${cls.w}))`;
  const notWordBoundary = `(?:(?<=${cls.w})(?=${cls.w})|(?<!${cls.w})(?!${cls.w}))`;
  let out = '';

  // Translate the escape at p[i] (a backslash); returns [text, next index, isSingleChar].
  const escape = (at, inClass) => {
    const c = p[at + 1];
    if (c === undefined) throw new Error('bad escape (end of pattern)');
    if ('wWsSdD'.includes(c)) {
      const k = cls[c];
      return [k, at + 2, false];
    }
    if (c === 'b') return [inClass ? '\\x08' : wordBoundary, at + 2, inClass];
    if (!inClass && c === 'B') return [notWordBoundary, at + 2, false];
    if (!inClass && c === 'A') return ['(?<![\\s\\S])', at + 2, false];
    if (!inClass && c === 'Z') return ['(?![\\s\\S])', at + 2, false];
    if ('ntrfv'.includes(c)) return [`\\${c}`, at + 2, true];
    if (c === 'a') return ['\\x07', at + 2, true];
    if (c === 'x') {
      const hex = p.slice(at + 2, at + 4);
      return [`\\u{${hex}}`, at + 4, true];
    }
    if (c === 'u') {
      const hex = p.slice(at + 2, at + 6);
      return [`\\u{${hex}}`, at + 6, true];
    }
    if (c === 'U') {
      const hex = p.slice(at + 2, at + 10);
      return [`\\u{${hex.replace(/^0+(?=.)/, '')}}`, at + 10, true];
    }
    if (c >= '0' && c <= '9') {
      // Octal escapes (\0, \012, \101) and backreferences (\1 .. \99).
      const octal = /^[0-7]{0,3}/.exec(p.slice(at + 1))[0];
      if (c === '0' || (inClass && octal.length > 0) || octal.length === 3) {
        const digits = c === '0' ? /^0[0-7]{0,2}/.exec(p.slice(at + 1))[0] : octal;
        const cp = parseInt(digits, 8);
        return [`\\u{${cp.toString(16)}}`, at + 1 + digits.length, true];
      }
      const ref = /^[0-9]{1,2}/.exec(p.slice(at + 1))[0];
      return [`\\${ref}`, at + 1 + ref.length, false];
    }
    // Any other escaped character stands for itself.
    const ch = String.fromCodePoint(p.codePointAt(at + 1));
    if (!inClass && turkicI && TURKIC_I.includes(ch)) return [`[${TURKIC_I}]`, at + 1 + ch.length, true];
    return [literal(ch, inClass), at + 1 + ch.length, true];
  };

  while (i < n) {
    const c = p[i];
    if (verbose && /\s/.test(c)) {
      i += 1;
      continue;
    }
    if (verbose && c === '#') {
      while (i < n && p[i] !== '\n') i += 1;
      continue;
    }
    if (c === '\\') {
      const [text, next] = escape(i, false);
      out += text;
      i = next;
    } else if (c === '[') {
      // Character class.
      let j = i + 1;
      let body = '';
      if (p[j] === '^') {
        body += '^';
        j += 1;
      }
      let first = true;
      let lastWasChar = false;
      // Track whether the class holds i, I, ı or İ (alone or inside a range) for turkicI.
      let rangeLo = null;
      let pendingRange = false;
      let hasTurkicI = false;
      while (j < n && (p[j] !== ']' || first)) {
        let piece;
        let single;
        if (p[j] === '\\') {
          [piece, j, single] = escape(j, true);
        } else if (p[j] === '-' && !first && lastWasChar && p[j + 1] !== ']' && j + 1 < n) {
          piece = '-';
          single = false;
          j += 1;
          body += piece;
          lastWasChar = false;
          first = false;
          pendingRange = true;
          continue;
        } else {
          const ch = String.fromCodePoint(p.codePointAt(j));
          piece = literal(ch, true);
          single = true;
          j += ch.length;
        }
        body += piece;
        lastWasChar = single;
        first = false;
        if (single) {
          const cp = classPieceCodePoint(piece);
          const lo = pendingRange ? Math.min(rangeLo, cp) : cp;
          const hi = pendingRange ? Math.max(rangeLo, cp) : cp;
          if ([0x49, 0x69, 0x130, 0x131].some((t) => t >= lo && t <= hi)) hasTurkicI = true;
          rangeLo = cp;
        }
        pendingRange = false;
      }
      if (j >= n) throw new Error(`unterminated character set at position ${i}`);
      out += `[${body}${turkicI && hasTurkicI ? TURKIC_I : ''}]`;
      i = j + 1;
    } else if (c === '(') {
      if (p.startsWith('(?P<', i)) {
        // Copy the group name as is (no case-variant classes inside it).
        const close = p.indexOf('>', i);
        out += `(?<${p.slice(i + 4, close + 1)}`;
        i = close + 1;
      } else if (p.startsWith('(?P=', i)) {
        const close = p.indexOf(')', i);
        out += `\\k<${p.slice(i + 4, close)}>`;
        i = close + 1;
      } else if (p.startsWith('(?#', i)) {
        i = p.indexOf(')', i) + 1;
      } else {
        out += '(';
        i += 1;
      }
    } else if (c === '{') {
      // Python reads {m}, {m,}, {,n} and {m,n} as repeats; anything else (including {}) is a literal brace.
      const m = /^\{(\d*)(?:(,)(\d*))?\}/.exec(p.slice(i));
      if (m && (m[1] !== '' || m[2] !== undefined)) {
        out += m[2] === undefined ? `{${m[1]}}` : `{${m[1] || '0'},${m[3]}}`;
        i += m[0].length;
      } else {
        out += '\\{';
        i += 1;
      }
    } else if (c === '}' || c === ']') {
      out += `\\${c}`;
      i += 1;
    } else if (c === '.') {
      out += dotall ? '[\\s\\S]' : '[^\\n]';
      i += 1;
    } else if (c === '$') {
      out += multiline ? '(?=\\n|(?![\\s\\S]))' : '(?=\\n?(?![\\s\\S]))';
      i += 1;
    } else if (c === '^') {
      out += multiline ? '(?:(?<![\\s\\S])|(?<=\\n))' : '(?<![\\s\\S])';
      i += 1;
    } else if (c === '/') {
      out += '\\/';
      i += 1;
    } else {
      const ch = String.fromCodePoint(p.codePointAt(i));
      out += turkicI && TURKIC_I.includes(ch) ? `[${TURKIC_I}]` : ch;
      i += ch.length;
    }
  }
  return { source: out, ignoreCase: flags.has('i') };
}

// re.escape(text) as Python 3.7+ writes it; pyRe() turns the result back into valid JS.
export function pyReEscape(text) {
  return String(text).replace(/[()[\]{}?*+\-|^$\\.&~# \t\n\r\v\f]/g, (ch) => {
    const named = { '\t': '\\t', '\n': '\\n', '\r': '\\r', '\v': '\\v', '\f': '\\f' }[ch];
    return named ?? `\\${ch}`;
  });
}

// A match object like Python's re.Match.
export class PyMatch {
  constructor(result, string) {
    this.result = result;
    this.string = string;
  }

  // m.group(), m.group(1), m.group("name"), m.group(1, 2).
  group(...ids) {
    if (ids.length === 0) return this.result[0];
    if (ids.length > 1) return ids.map((id) => this.group(id));
    const id = ids[0];
    const value = typeof id === 'string' ? this.result.groups?.[id] : this.result[id];
    return value === undefined ? null : value;
  }

  // m.groups(default=None).
  groups(dflt = null) {
    return this.result.slice(1).map((v) => (v === undefined ? dflt : v));
  }

  // m.groupdict(default=None).
  groupdict(dflt = null) {
    const out = {};
    for (const [k, v] of Object.entries(this.result.groups ?? {})) out[k] = v === undefined ? dflt : v;
    return out;
  }

  // m.start(g), m.end(g), m.span(g) in UTF-16 indices; -1 for a group that did not take part.
  start(id = 0) {
    const span = this.span(id);
    return span[0];
  }

  end(id = 0) {
    const span = this.span(id);
    return span[1];
  }

  span(id = 0) {
    const indices = typeof id === 'string' ? this.result.indices.groups?.[id] : this.result.indices[id];
    return indices ? [indices[0], indices[1]] : [-1, -1];
  }
}

// A compiled pattern like Python's re.Pattern.
export class PyPattern {
  constructor(pattern, flags = '') {
    this.pattern = pattern;
    const { source, ignoreCase } = translatePattern(pattern, flags);
    this.base = `dv${ignoreCase ? 'i' : ''}`;
    this.source = source;
    this.compiled = {};
  }

  // The JS RegExp objects are built on first use: most patterns only ever need one of them.
  lazy(name, source, flags) {
    if (!this.compiled[name]) this.compiled[name] = new RegExp(source, flags);
    return this.compiled[name];
  }

  get re() {
    return this.lazy('re', this.source, this.base);
  }

  get reGlobal() {
    return this.lazy('reGlobal', this.source, `${this.base}g`);
  }

  get reSticky() {
    return this.lazy('reSticky', this.source, `${this.base}y`);
  }

  get reFull() {
    return this.lazy('reFull', `(?:${this.source})(?![\\s\\S])`, `${this.base}y`);
  }

  // pattern.search(string, pos=0).
  search(string, pos = 0) {
    this.reGlobal.lastIndex = pos;
    const result = this.reGlobal.exec(string);
    return result ? new PyMatch(result, string) : null;
  }

  // pattern.match(string): only at the start.
  match(string, pos = 0) {
    this.reSticky.lastIndex = pos;
    const result = this.reSticky.exec(string);
    return result ? new PyMatch(result, string) : null;
  }

  // pattern.fullmatch(string): the whole string.
  fullmatch(string) {
    this.reFull.lastIndex = 0;
    const result = this.reFull.exec(string);
    return result ? new PyMatch(result, string) : null;
  }

  // pattern.finditer(string): every non-overlapping match.
  *finditer(string) {
    this.reGlobal.lastIndex = 0;
    const re = new RegExp(this.reGlobal.source, this.reGlobal.flags);
    for (const result of string.matchAll(re)) yield new PyMatch(result, string);
  }

  // pattern.findall(string): whole matches, the one group, or tuples of groups ("" for unmatched groups).
  findall(string) {
    const out = [];
    for (const m of this.finditer(string)) {
      const groups = m.result.length - 1;
      if (groups === 0) out.push(m.result[0]);
      else if (groups === 1) out.push(m.result[1] ?? '');
      else out.push(m.result.slice(1).map((v) => v ?? ''));
    }
    return out;
  }

  // pattern.sub(repl, string, count=0): repl is a Python template string or a function of a PyMatch.
  sub(repl, string, count = 0) {
    return this.subn(repl, string, count)[0];
  }

  // pattern.subn(repl, string, count=0).
  subn(repl, string, count = 0) {
    let done = 0;
    const re = new RegExp(this.reGlobal.source, this.reGlobal.flags);
    const result = string.replace(re, (...args) => {
      const matchText = args[0];
      if (count > 0 && done >= count) return matchText;
      done += 1;
      const hasGroups = typeof args[args.length - 1] === 'object';
      const offset = hasGroups ? args[args.length - 3] : args[args.length - 2];
      const groupValues = args.slice(1, hasGroups ? -3 : -2);
      const fake = Object.assign([matchText, ...groupValues], {
        index: offset,
        groups: hasGroups ? args[args.length - 1] : undefined,
        indices: [[offset, offset + matchText.length]],
      });
      const m = new PyMatch(fake, string);
      return typeof repl === 'function' ? pyStr(repl(m)) : expandTemplate(repl, m);
    });
    return [result, done];
  }

  // pattern.split(string, maxsplit=0): groups are kept in the result (null when unmatched).
  split(string, maxsplit = 0) {
    const out = [];
    let last = 0;
    let splits = 0;
    for (const m of this.finditer(string)) {
      if (maxsplit > 0 && splits >= maxsplit) break;
      out.push(string.slice(last, m.start()));
      for (const g of m.result.slice(1)) out.push(g === undefined ? null : g);
      last = m.end();
      splits += 1;
    }
    out.push(string.slice(last));
    return out;
  }
}

// Expand a Python replacement template: \1, \g<1>, \g<name>, \n and \\.
function expandTemplate(template, m) {
  let out = '';
  for (let i = 0; i < template.length; i += 1) {
    const c = template[i];
    if (c !== '\\') {
      out += c;
      continue;
    }
    const next = template[i + 1];
    if (next === 'g') {
      const close = template.indexOf('>', i);
      const name = template.slice(i + 3, close);
      out += m.group(/^\d+$/.test(name) ? Number(name) : name) ?? '';
      i = close;
    } else if (next >= '0' && next <= '9') {
      const ref = /^\d{1,2}/.exec(template.slice(i + 1))[0];
      out += m.group(Number(ref)) ?? '';
      i += ref.length;
    } else {
      const named = { n: '\n', t: '\t', r: '\r', f: '\f', v: '\v', a: '\x07', b: '\b', '\\': '\\' }[next];
      if (named !== undefined) out += named;
      else out += `\\${next}`;
      i += 1;
    }
  }
  return out;
}

// Compiled pattern cache, like re's own cache.
const patternCache = new Map();

// re.compile(pattern, flags): flags is a string of Python flag letters, "i" for re.I, "m", "s", "x".
export function pyRe(pattern, flags = '') {
  const key = `${flags}\u0000${pattern}`;
  let compiled = patternCache.get(key);
  if (!compiled) {
    compiled = new PyPattern(pattern, flags);
    patternCache.set(key, compiled);
  }
  return compiled;
}

// Module-level shortcuts: re.search, re.match, re.fullmatch, re.sub, re.findall, re.split.
export const pyReSearch = (pattern, string, flags = '') => pyRe(pattern, flags).search(string);
export const pyReMatch = (pattern, string, flags = '') => pyRe(pattern, flags).match(string);
export const pyReFullmatch = (pattern, string, flags = '') => pyRe(pattern, flags).fullmatch(string);
export const pyReSub = (pattern, repl, string, count = 0, flags = '') => pyRe(pattern, flags).sub(repl, string, count);
export const pyReFindall = (pattern, string, flags = '') => pyRe(pattern, flags).findall(string);
export const pyReSplit = (pattern, string, maxsplit = 0, flags = '') => pyRe(pattern, flags).split(string, maxsplit);

// ============ GENERATED TABLES (Python 3.9.6, Unicode 13.0.0) ============
// Do not edit by hand: these come from unicodedata and str methods of the reference Python.
const TABLES = {"unicode":"13.0.0","ranges":{"alpha":"41-5a,61-7a,aa,b5,ba,c0-d6,d8-f6,f8-2c1,2c6-2d1,2e0-2e4,2ec,2ee,370-374,376-377,37a-37d,37f,386,388-38a,38c,38e-3a1,3a3-3f5,3f7-481,48a-52f,531-556,559,560-588,5d0-5ea,5ef-5f2,620-64a,66e-66f,671-6d3,6d5,6e5-6e6,6ee-6ef,6fa-6fc,6ff,710,712-72f,74d-7a5,7b1,7ca-7ea,7f4-7f5,7fa,800-815,81a,824,828,840-858,860-86a,8a0-8b4,8b6-8c7,904-939,93d,950,958-961,971-980,985-98c,98f-990,993-9a8,9aa-9b0,9b2,9b6-9b9,9bd,9ce,9dc-9dd,9df-9e1,9f0-9f1,9fc,a05-a0a,a0f-a10,a13-a28,a2a-a30,a32-a33,a35-a36,a38-a39,a59-a5c,a5e,a72-a74,a85-a8d,a8f-a91,a93-aa8,aaa-ab0,ab2-ab3,ab5-ab9,abd,ad0,ae0-ae1,af9,b05-b0c,b0f-b10,b13-b28,b2a-b30,b32-b33,b35-b39,b3d,b5c-b5d,b5f-b61,b71,b83,b85-b8a,b8e-b90,b92-b95,b99-b9a,b9c,b9e-b9f,ba3-ba4,ba8-baa,bae-bb9,bd0,c05-c0c,c0e-c10,c12-c28,c2a-c39,c3d,c58-c5a,c60-c61,c80,c85-c8c,c8e-c90,c92-ca8,caa-cb3,cb5-cb9,cbd,cde,ce0-ce1,cf1-cf2,d04-d0c,d0e-d10,d12-d3a,d3d,d4e,d54-d56,d5f-d61,d7a-d7f,d85-d96,d9a-db1,db3-dbb,dbd,dc0-dc6,e01-e30,e32-e33,e40-e46,e81-e82,e84,e86-e8a,e8c-ea3,ea5,ea7-eb0,eb2-eb3,ebd,ec0-ec4,ec6,edc-edf,f00,f40-f47,f49-f6c,f88-f8c,1000-102a,103f,1050-1055,105a-105d,1061,1065-1066,106e-1070,1075-1081,108e,10a0-10c5,10c7,10cd,10d0-10fa,10fc-1248,124a-124d,1250-1256,1258,125a-125d,1260-1288,128a-128d,1290-12b0,12b2-12b5,12b8-12be,12c0,12c2-12c5,12c8-12d6,12d8-1310,1312-1315,1318-135a,1380-138f,13a0-13f5,13f8-13fd,1401-166c,166f-167f,1681-169a,16a0-16ea,16f1-16f8,1700-170c,170e-1711,1720-1731,1740-1751,1760-176c,176e-1770,1780-17b3,17d7,17dc,1820-1878,1880-1884,1887-18a8,18aa,18b0-18f5,1900-191e,1950-196d,1970-1974,1980-19ab,19b0-19c9,1a00-1a16,1a20-1a54,1aa7,1b05-1b33,1b45-1b4b,1b83-1ba0,1bae-1baf,1bba-1be5,1c00-1c23,1c4d-1c4f,1c5a-1c7d,1c80-1c88,1c90-1cba,1cbd-1cbf,1ce9-1cec,1cee-1cf3,1cf5-1cf6,1cfa,1d00-1dbf,1e00-1f15,1f18-1f1d,1f20-1f45,1f48-1f4d,1f50-1f57,1f59,1f5b,1f5d,1f5f-1f7d,1f80-1fb4,1fb6-1fbc,1fbe,1fc2-1fc4,1fc6-1fcc,1fd0-1fd3,1fd6-1fdb,1fe0-1fec,1ff2-1ff4,1ff6-1ffc,2071,207f,2090-209c,2102,2107,210a-2113,2115,2119-211d,2124,2126,2128,212a-212d,212f-2139,213c-213f,2145-2149,214e,2183-2184,2c00-2c2e,2c30-2c5e,2c60-2ce4,2ceb-2cee,2cf2-2cf3,2d00-2d25,2d27,2d2d,2d30-2d67,2d6f,2d80-2d96,2da0-2da6,2da8-2dae,2db0-2db6,2db8-2dbe,2dc0-2dc6,2dc8-2dce,2dd0-2dd6,2dd8-2dde,2e2f,3005-3006,3031-3035,303b-303c,3041-3096,309d-309f,30a1-30fa,30fc-30ff,3105-312f,3131-318e,31a0-31bf,31f0-31ff,3400-4dbf,4e00-9ffc,a000-a48c,a4d0-a4fd,a500-a60c,a610-a61f,a62a-a62b,a640-a66e,a67f-a69d,a6a0-a6e5,a717-a71f,a722-a788,a78b-a7bf,a7c2-a7ca,a7f5-a801,a803-a805,a807-a80a,a80c-a822,a840-a873,a882-a8b3,a8f2-a8f7,a8fb,a8fd-a8fe,a90a-a925,a930-a946,a960-a97c,a984-a9b2,a9cf,a9e0-a9e4,a9e6-a9ef,a9fa-a9fe,aa00-aa28,aa40-aa42,aa44-aa4b,aa60-aa76,aa7a,aa7e-aaaf,aab1,aab5-aab6,aab9-aabd,aac0,aac2,aadb-aadd,aae0-aaea,aaf2-aaf4,ab01-ab06,ab09-ab0e,ab11-ab16,ab20-ab26,ab28-ab2e,ab30-ab5a,ab5c-ab69,ab70-abe2,ac00-d7a3,d7b0-d7c6,d7cb-d7fb,f900-fa6d,fa70-fad9,fb00-fb06,fb13-fb17,fb1d,fb1f-fb28,fb2a-fb36,fb38-fb3c,fb3e,fb40-fb41,fb43-fb44,fb46-fbb1,fbd3-fd3d,fd50-fd8f,fd92-fdc7,fdf0-fdfb,fe70-fe74,fe76-fefc,ff21-ff3a,ff41-ff5a,ff66-ffbe,ffc2-ffc7,ffca-ffcf,ffd2-ffd7,ffda-ffdc,10000-1000b,1000d-10026,10028-1003a,1003c-1003d,1003f-1004d,10050-1005d,10080-100fa,10280-1029c,102a0-102d0,10300-1031f,1032d-10340,10342-10349,10350-10375,10380-1039d,103a0-103c3,103c8-103cf,10400-1049d,104b0-104d3,104d8-104fb,10500-10527,10530-10563,10600-10736,10740-10755,10760-10767,10800-10805,10808,1080a-10835,10837-10838,1083c,1083f-10855,10860-10876,10880-1089e,108e0-108f2,108f4-108f5,10900-10915,10920-10939,10980-109b7,109be-109bf,10a00,10a10-10a13,10a15-10a17,10a19-10a35,10a60-10a7c,10a80-10a9c,10ac0-10ac7,10ac9-10ae4,10b00-10b35,10b40-10b55,10b60-10b72,10b80-10b91,10c00-10c48,10c80-10cb2,10cc0-10cf2,10d00-10d23,10e80-10ea9,10eb0-10eb1,10f00-10f1c,10f27,10f30-10f45,10fb0-10fc4,10fe0-10ff6,11003-11037,11083-110af,110d0-110e8,11103-11126,11144,11147,11150-11172,11176,11183-111b2,111c1-111c4,111da,111dc,11200-11211,11213-1122b,11280-11286,11288,1128a-1128d,1128f-1129d,1129f-112a8,112b0-112de,11305-1130c,1130f-11310,11313-11328,1132a-11330,11332-11333,11335-11339,1133d,11350,1135d-11361,11400-11434,11447-1144a,1145f-11461,11480-114af,114c4-114c5,114c7,11580-115ae,115d8-115db,11600-1162f,11644,11680-116aa,116b8,11700-1171a,11800-1182b,118a0-118df,118ff-11906,11909,1190c-11913,11915-11916,11918-1192f,1193f,11941,119a0-119a7,119aa-119d0,119e1,119e3,11a00,11a0b-11a32,11a3a,11a50,11a5c-11a89,11a9d,11ac0-11af8,11c00-11c08,11c0a-11c2e,11c40,11c72-11c8f,11d00-11d06,11d08-11d09,11d0b-11d30,11d46,11d60-11d65,11d67-11d68,11d6a-11d89,11d98,11ee0-11ef2,11fb0,12000-12399,12480-12543,13000-1342e,14400-14646,16800-16a38,16a40-16a5e,16ad0-16aed,16b00-16b2f,16b40-16b43,16b63-16b77,16b7d-16b8f,16e40-16e7f,16f00-16f4a,16f50,16f93-16f9f,16fe0-16fe1,16fe3,17000-187f7,18800-18cd5,18d00-18d08,1b000-1b11e,1b150-1b152,1b164-1b167,1b170-1b2fb,1bc00-1bc6a,1bc70-1bc7c,1bc80-1bc88,1bc90-1bc99,1d400-1d454,1d456-1d49c,1d49e-1d49f,1d4a2,1d4a5-1d4a6,1d4a9-1d4ac,1d4ae-1d4b9,1d4bb,1d4bd-1d4c3,1d4c5-1d505,1d507-1d50a,1d50d-1d514,1d516-1d51c,1d51e-1d539,1d53b-1d53e,1d540-1d544,1d546,1d54a-1d550,1d552-1d6a5,1d6a8-1d6c0,1d6c2-1d6da,1d6dc-1d6fa,1d6fc-1d714,1d716-1d734,1d736-1d74e,1d750-1d76e,1d770-1d788,1d78a-1d7a8,1d7aa-1d7c2,1d7c4-1d7cb,1e100-1e12c,1e137-1e13d,1e14e,1e2c0-1e2eb,1e800-1e8c4,1e900-1e943,1e94b,1ee00-1ee03,1ee05-1ee1f,1ee21-1ee22,1ee24,1ee27,1ee29-1ee32,1ee34-1ee37,1ee39,1ee3b,1ee42,1ee47,1ee49,1ee4b,1ee4d-1ee4f,1ee51-1ee52,1ee54,1ee57,1ee59,1ee5b,1ee5d,1ee5f,1ee61-1ee62,1ee64,1ee67-1ee6a,1ee6c-1ee72,1ee74-1ee77,1ee79-1ee7c,1ee7e,1ee80-1ee89,1ee8b-1ee9b,1eea1-1eea3,1eea5-1eea9,1eeab-1eebb,20000-2a6dd,2a700-2b734,2b740-2b81d,2b820-2cea1,2ceb0-2ebe0,2f800-2fa1d,30000-3134a","word":"30-39,41-5a,5f,61-7a,aa,b2-b3,b5,b9-ba,bc-be,c0-d6,d8-f6,f8-2c1,2c6-2d1,2e0-2e4,2ec,2ee,370-374,376-377,37a-37d,37f,386,388-38a,38c,38e-3a1,3a3-3f5,3f7-481,48a-52f,531-556,559,560-588,5d0-5ea,5ef-5f2,620-64a,660-669,66e-66f,671-6d3,6d5,6e5-6e6,6ee-6fc,6ff,710,712-72f,74d-7a5,7b1,7c0-7ea,7f4-7f5,7fa,800-815,81a,824,828,840-858,860-86a,8a0-8b4,8b6-8c7,904-939,93d,950,958-961,966-96f,971-980,985-98c,98f-990,993-9a8,9aa-9b0,9b2,9b6-9b9,9bd,9ce,9dc-9dd,9df-9e1,9e6-9f1,9f4-9f9,9fc,a05-a0a,a0f-a10,a13-a28,a2a-a30,a32-a33,a35-a36,a38-a39,a59-a5c,a5e,a66-a6f,a72-a74,a85-a8d,a8f-a91,a93-aa8,aaa-ab0,ab2-ab3,ab5-ab9,abd,ad0,ae0-ae1,ae6-aef,af9,b05-b0c,b0f-b10,b13-b28,b2a-b30,b32-b33,b35-b39,b3d,b5c-b5d,b5f-b61,b66-b6f,b71-b77,b83,b85-b8a,b8e-b90,b92-b95,b99-b9a,b9c,b9e-b9f,ba3-ba4,ba8-baa,bae-bb9,bd0,be6-bf2,c05-c0c,c0e-c10,c12-c28,c2a-c39,c3d,c58-c5a,c60-c61,c66-c6f,c78-c7e,c80,c85-c8c,c8e-c90,c92-ca8,caa-cb3,cb5-cb9,cbd,cde,ce0-ce1,ce6-cef,cf1-cf2,d04-d0c,d0e-d10,d12-d3a,d3d,d4e,d54-d56,d58-d61,d66-d78,d7a-d7f,d85-d96,d9a-db1,db3-dbb,dbd,dc0-dc6,de6-def,e01-e30,e32-e33,e40-e46,e50-e59,e81-e82,e84,e86-e8a,e8c-ea3,ea5,ea7-eb0,eb2-eb3,ebd,ec0-ec4,ec6,ed0-ed9,edc-edf,f00,f20-f33,f40-f47,f49-f6c,f88-f8c,1000-102a,103f-1049,1050-1055,105a-105d,1061,1065-1066,106e-1070,1075-1081,108e,1090-1099,10a0-10c5,10c7,10cd,10d0-10fa,10fc-1248,124a-124d,1250-1256,1258,125a-125d,1260-1288,128a-128d,1290-12b0,12b2-12b5,12b8-12be,12c0,12c2-12c5,12c8-12d6,12d8-1310,1312-1315,1318-135a,1369-137c,1380-138f,13a0-13f5,13f8-13fd,1401-166c,166f-167f,1681-169a,16a0-16ea,16ee-16f8,1700-170c,170e-1711,1720-1731,1740-1751,1760-176c,176e-1770,1780-17b3,17d7,17dc,17e0-17e9,17f0-17f9,1810-1819,1820-1878,1880-1884,1887-18a8,18aa,18b0-18f5,1900-191e,1946-196d,1970-1974,1980-19ab,19b0-19c9,19d0-19da,1a00-1a16,1a20-1a54,1a80-1a89,1a90-1a99,1aa7,1b05-1b33,1b45-1b4b,1b50-1b59,1b83-1ba0,1bae-1be5,1c00-1c23,1c40-1c49,1c4d-1c7d,1c80-1c88,1c90-1cba,1cbd-1cbf,1ce9-1cec,1cee-1cf3,1cf5-1cf6,1cfa,1d00-1dbf,1e00-1f15,1f18-1f1d,1f20-1f45,1f48-1f4d,1f50-1f57,1f59,1f5b,1f5d,1f5f-1f7d,1f80-1fb4,1fb6-1fbc,1fbe,1fc2-1fc4,1fc6-1fcc,1fd0-1fd3,1fd6-1fdb,1fe0-1fec,1ff2-1ff4,1ff6-1ffc,2070-2071,2074-2079,207f-2089,2090-209c,2102,2107,210a-2113,2115,2119-211d,2124,2126,2128,212a-212d,212f-2139,213c-213f,2145-2149,214e,2150-2189,2460-249b,24ea-24ff,2776-2793,2c00-2c2e,2c30-2c5e,2c60-2ce4,2ceb-2cee,2cf2-2cf3,2cfd,2d00-2d25,2d27,2d2d,2d30-2d67,2d6f,2d80-2d96,2da0-2da6,2da8-2dae,2db0-2db6,2db8-2dbe,2dc0-2dc6,2dc8-2dce,2dd0-2dd6,2dd8-2dde,2e2f,3005-3007,3021-3029,3031-3035,3038-303c,3041-3096,309d-309f,30a1-30fa,30fc-30ff,3105-312f,3131-318e,3192-3195,31a0-31bf,31f0-31ff,3220-3229,3248-324f,3251-325f,3280-3289,32b1-32bf,3400-4dbf,4e00-9ffc,a000-a48c,a4d0-a4fd,a500-a60c,a610-a62b,a640-a66e,a67f-a69d,a6a0-a6ef,a717-a71f,a722-a788,a78b-a7bf,a7c2-a7ca,a7f5-a801,a803-a805,a807-a80a,a80c-a822,a830-a835,a840-a873,a882-a8b3,a8d0-a8d9,a8f2-a8f7,a8fb,a8fd-a8fe,a900-a925,a930-a946,a960-a97c,a984-a9b2,a9cf-a9d9,a9e0-a9e4,a9e6-a9fe,aa00-aa28,aa40-aa42,aa44-aa4b,aa50-aa59,aa60-aa76,aa7a,aa7e-aaaf,aab1,aab5-aab6,aab9-aabd,aac0,aac2,aadb-aadd,aae0-aaea,aaf2-aaf4,ab01-ab06,ab09-ab0e,ab11-ab16,ab20-ab26,ab28-ab2e,ab30-ab5a,ab5c-ab69,ab70-abe2,abf0-abf9,ac00-d7a3,d7b0-d7c6,d7cb-d7fb,f900-fa6d,fa70-fad9,fb00-fb06,fb13-fb17,fb1d,fb1f-fb28,fb2a-fb36,fb38-fb3c,fb3e,fb40-fb41,fb43-fb44,fb46-fbb1,fbd3-fd3d,fd50-fd8f,fd92-fdc7,fdf0-fdfb,fe70-fe74,fe76-fefc,ff10-ff19,ff21-ff3a,ff41-ff5a,ff66-ffbe,ffc2-ffc7,ffca-ffcf,ffd2-ffd7,ffda-ffdc,10000-1000b,1000d-10026,10028-1003a,1003c-1003d,1003f-1004d,10050-1005d,10080-100fa,10107-10133,10140-10178,1018a-1018b,10280-1029c,102a0-102d0,102e1-102fb,10300-10323,1032d-1034a,10350-10375,10380-1039d,103a0-103c3,103c8-103cf,103d1-103d5,10400-1049d,104a0-104a9,104b0-104d3,104d8-104fb,10500-10527,10530-10563,10600-10736,10740-10755,10760-10767,10800-10805,10808,1080a-10835,10837-10838,1083c,1083f-10855,10858-10876,10879-1089e,108a7-108af,108e0-108f2,108f4-108f5,108fb-1091b,10920-10939,10980-109b7,109bc-109cf,109d2-10a00,10a10-10a13,10a15-10a17,10a19-10a35,10a40-10a48,10a60-10a7e,10a80-10a9f,10ac0-10ac7,10ac9-10ae4,10aeb-10aef,10b00-10b35,10b40-10b55,10b58-10b72,10b78-10b91,10ba9-10baf,10c00-10c48,10c80-10cb2,10cc0-10cf2,10cfa-10d23,10d30-10d39,10e60-10e7e,10e80-10ea9,10eb0-10eb1,10f00-10f27,10f30-10f45,10f51-10f54,10fb0-10fcb,10fe0-10ff6,11003-11037,11052-1106f,11083-110af,110d0-110e8,110f0-110f9,11103-11126,11136-1113f,11144,11147,11150-11172,11176,11183-111b2,111c1-111c4,111d0-111da,111dc,111e1-111f4,11200-11211,11213-1122b,11280-11286,11288,1128a-1128d,1128f-1129d,1129f-112a8,112b0-112de,112f0-112f9,11305-1130c,1130f-11310,11313-11328,1132a-11330,11332-11333,11335-11339,1133d,11350,1135d-11361,11400-11434,11447-1144a,11450-11459,1145f-11461,11480-114af,114c4-114c5,114c7,114d0-114d9,11580-115ae,115d8-115db,11600-1162f,11644,11650-11659,11680-116aa,116b8,116c0-116c9,11700-1171a,11730-1173b,11800-1182b,118a0-118f2,118ff-11906,11909,1190c-11913,11915-11916,11918-1192f,1193f,11941,11950-11959,119a0-119a7,119aa-119d0,119e1,119e3,11a00,11a0b-11a32,11a3a,11a50,11a5c-11a89,11a9d,11ac0-11af8,11c00-11c08,11c0a-11c2e,11c40,11c50-11c6c,11c72-11c8f,11d00-11d06,11d08-11d09,11d0b-11d30,11d46,11d50-11d59,11d60-11d65,11d67-11d68,11d6a-11d89,11d98,11da0-11da9,11ee0-11ef2,11fb0,11fc0-11fd4,12000-12399,12400-1246e,12480-12543,13000-1342e,14400-14646,16800-16a38,16a40-16a5e,16a60-16a69,16ad0-16aed,16b00-16b2f,16b40-16b43,16b50-16b59,16b5b-16b61,16b63-16b77,16b7d-16b8f,16e40-16e96,16f00-16f4a,16f50,16f93-16f9f,16fe0-16fe1,16fe3,17000-187f7,18800-18cd5,18d00-18d08,1b000-1b11e,1b150-1b152,1b164-1b167,1b170-1b2fb,1bc00-1bc6a,1bc70-1bc7c,1bc80-1bc88,1bc90-1bc99,1d2e0-1d2f3,1d360-1d378,1d400-1d454,1d456-1d49c,1d49e-1d49f,1d4a2,1d4a5-1d4a6,1d4a9-1d4ac,1d4ae-1d4b9,1d4bb,1d4bd-1d4c3,1d4c5-1d505,1d507-1d50a,1d50d-1d514,1d516-1d51c,1d51e-1d539,1d53b-1d53e,1d540-1d544,1d546,1d54a-1d550,1d552-1d6a5,1d6a8-1d6c0,1d6c2-1d6da,1d6dc-1d6fa,1d6fc-1d714,1d716-1d734,1d736-1d74e,1d750-1d76e,1d770-1d788,1d78a-1d7a8,1d7aa-1d7c2,1d7c4-1d7cb,1d7ce-1d7ff,1e100-1e12c,1e137-1e13d,1e140-1e149,1e14e,1e2c0-1e2eb,1e2f0-1e2f9,1e800-1e8c4,1e8c7-1e8cf,1e900-1e943,1e94b,1e950-1e959,1ec71-1ecab,1ecad-1ecaf,1ecb1-1ecb4,1ed01-1ed2d,1ed2f-1ed3d,1ee00-1ee03,1ee05-1ee1f,1ee21-1ee22,1ee24,1ee27,1ee29-1ee32,1ee34-1ee37,1ee39,1ee3b,1ee42,1ee47,1ee49,1ee4b,1ee4d-1ee4f,1ee51-1ee52,1ee54,1ee57,1ee59,1ee5b,1ee5d,1ee5f,1ee61-1ee62,1ee64,1ee67-1ee6a,1ee6c-1ee72,1ee74-1ee77,1ee79-1ee7c,1ee7e,1ee80-1ee89,1ee8b-1ee9b,1eea1-1eea3,1eea5-1eea9,1eeab-1eebb,1f100-1f10c,1fbf0-1fbf9,20000-2a6dd,2a700-2b734,2b740-2b81d,2b820-2cea1,2ceb0-2ebe0,2f800-2fa1d,30000-3134a","decimal":"30-39,660-669,6f0-6f9,7c0-7c9,966-96f,9e6-9ef,a66-a6f,ae6-aef,b66-b6f,be6-bef,c66-c6f,ce6-cef,d66-d6f,de6-def,e50-e59,ed0-ed9,f20-f29,1040-1049,1090-1099,17e0-17e9,1810-1819,1946-194f,19d0-19d9,1a80-1a89,1a90-1a99,1b50-1b59,1bb0-1bb9,1c40-1c49,1c50-1c59,a620-a629,a8d0-a8d9,a900-a909,a9d0-a9d9,a9f0-a9f9,aa50-aa59,abf0-abf9,ff10-ff19,104a0-104a9,10d30-10d39,11066-1106f,110f0-110f9,11136-1113f,111d0-111d9,112f0-112f9,11450-11459,114d0-114d9,11650-11659,116c0-116c9,11730-11739,118e0-118e9,11950-11959,11c50-11c59,11d50-11d59,11da0-11da9,16a60-16a69,16b50-16b59,1d7ce-1d7ff,1e140-1e149,1e2f0-1e2f9,1e950-1e959,1fbf0-1fbf9","digit":"30-39,b2-b3,b9,660-669,6f0-6f9,7c0-7c9,966-96f,9e6-9ef,a66-a6f,ae6-aef,b66-b6f,be6-bef,c66-c6f,ce6-cef,d66-d6f,de6-def,e50-e59,ed0-ed9,f20-f29,1040-1049,1090-1099,1369-1371,17e0-17e9,1810-1819,1946-194f,19d0-19da,1a80-1a89,1a90-1a99,1b50-1b59,1bb0-1bb9,1c40-1c49,1c50-1c59,2070,2074-2079,2080-2089,2460-2468,2474-247c,2488-2490,24ea,24f5-24fd,24ff,2776-277e,2780-2788,278a-2792,a620-a629,a8d0-a8d9,a900-a909,a9d0-a9d9,a9f0-a9f9,aa50-aa59,abf0-abf9,ff10-ff19,104a0-104a9,10a40-10a43,10d30-10d39,10e60-10e68,11052-1105a,11066-1106f,110f0-110f9,11136-1113f,111d0-111d9,112f0-112f9,11450-11459,114d0-114d9,11650-11659,116c0-116c9,11730-11739,118e0-118e9,11950-11959,11c50-11c59,11d50-11d59,11da0-11da9,16a60-16a69,16b50-16b59,1d7ce-1d7ff,1e140-1e149,1e2f0-1e2f9,1e950-1e959,1f100-1f10a,1fbf0-1fbf9","space":"9-d,1c-20,85,a0,1680,2000-200a,2028-2029,202f,205f,3000","cased":"41-5a,61-7a,b5,c0-d6,d8-f6,f8-1ba,1bc-1bf,1c4-293,295-2af,345,370-373,376-377,37b-37d,37f,386,388-38a,38c,38e-3a1,3a3-3f5,3f7-481,48a-52f,531-556,560-588,10a0-10c5,10c7,10cd,10d0-10fa,10fd-10ff,13a0-13f5,13f8-13fd,1c80-1c88,1c90-1cba,1cbd-1cbf,1d00-1d2b,1d6b-1d77,1d79-1d9a,1e00-1f15,1f18-1f1d,1f20-1f45,1f48-1f4d,1f50-1f57,1f59,1f5b,1f5d,1f5f-1f7d,1f80-1fb4,1fb6-1fbc,1fbe,1fc2-1fc4,1fc6-1fcc,1fd0-1fd3,1fd6-1fdb,1fe0-1fec,1ff2-1ff4,1ff6-1ffc,2102,2107,210a-2113,2115,2119-211d,2124,2126,2128,212a-212d,212f-2134,2139,213c-213f,2145-2149,214e,2160-217f,2183-2184,24b6-24e9,2c00-2c2e,2c30-2c5e,2c60-2c7b,2c7e-2ce4,2ceb-2cee,2cf2-2cf3,2d00-2d25,2d27,2d2d,a640-a66d,a680-a69b,a722-a76f,a771-a787,a78b-a78e,a790-a7bf,a7c2-a7ca,a7f5-a7f6,a7fa,ab30-ab5a,ab60-ab68,ab70-abbf,fb00-fb06,fb13-fb17,ff21-ff3a,ff41-ff5a,10400-1044f,104b0-104d3,104d8-104fb,10c80-10cb2,10cc0-10cf2,118a0-118df,16e40-16e7f,1d400-1d454,1d456-1d49c,1d49e-1d49f,1d4a2,1d4a5-1d4a6,1d4a9-1d4ac,1d4ae-1d4b9,1d4bb,1d4bd-1d4c3,1d4c5-1d505,1d507-1d50a,1d50d-1d514,1d516-1d51c,1d51e-1d539,1d53b-1d53e,1d540-1d544,1d546,1d54a-1d550,1d552-1d6a5,1d6a8-1d6c0,1d6c2-1d6da,1d6dc-1d6fa,1d6fc-1d714,1d716-1d734,1d736-1d74e,1d750-1d76e,1d770-1d788,1d78a-1d7a8,1d7aa-1d7c2,1d7c4-1d7cb,1e900-1e943,1f130-1f149,1f150-1f169,1f170-1f189","zerowidth":"0-1f,7f-9f,ad,300-36f,483-489,591-5bd,5bf,5c1-5c2,5c4-5c5,5c7,600-605,610-61a,61c,64b-65f,670,6d6-6dd,6df-6e4,6e7-6e8,6ea-6ed,70f,711,730-74a,7a6-7b0,7eb-7f3,7fd,816-819,81b-823,825-827,829-82d,859-85b,8d3-902,93a,93c,941-948,94d,951-957,962-963,981,9bc,9c1-9c4,9cd,9e2-9e3,9fe,a01-a02,a3c,a41-a42,a47-a48,a4b-a4d,a51,a70-a71,a75,a81-a82,abc,ac1-ac5,ac7-ac8,acd,ae2-ae3,afa-aff,b01,b3c,b3f,b41-b44,b4d,b55-b56,b62-b63,b82,bc0,bcd,c00,c04,c3e-c40,c46-c48,c4a-c4d,c55-c56,c62-c63,c81,cbc,cbf,cc6,ccc-ccd,ce2-ce3,d00-d01,d3b-d3c,d41-d44,d4d,d62-d63,d81,dca,dd2-dd4,dd6,e31,e34-e3a,e47-e4e,eb1,eb4-ebc,ec8-ecd,f18-f19,f35,f37,f39,f71-f7e,f80-f84,f86-f87,f8d-f97,f99-fbc,fc6,102d-1030,1032-1037,1039-103a,103d-103e,1058-1059,105e-1060,1071-1074,1082,1085-1086,108d,109d,135d-135f,1712-1714,1732-1734,1752-1753,1772-1773,17b4-17b5,17b7-17bd,17c6,17c9-17d3,17dd,180b-180e,1885-1886,18a9,1920-1922,1927-1928,1932,1939-193b,1a17-1a18,1a1b,1a56,1a58-1a5e,1a60,1a62,1a65-1a6c,1a73-1a7c,1a7f,1ab0-1ac0,1b00-1b03,1b34,1b36-1b3a,1b3c,1b42,1b6b-1b73,1b80-1b81,1ba2-1ba5,1ba8-1ba9,1bab-1bad,1be6,1be8-1be9,1bed,1bef-1bf1,1c2c-1c33,1c36-1c37,1cd0-1cd2,1cd4-1ce0,1ce2-1ce8,1ced,1cf4,1cf8-1cf9,1dc0-1df9,1dfb-1dff,200b-200f,202a-202e,2060-2064,2066-206f,20d0-20f0,2cef-2cf1,2d7f,2de0-2dff,302a-302d,3099-309a,a66f-a672,a674-a67d,a69e-a69f,a6f0-a6f1,a802,a806,a80b,a825-a826,a82c,a8c4-a8c5,a8e0-a8f1,a8ff,a926-a92d,a947-a951,a980-a982,a9b3,a9b6-a9b9,a9bc-a9bd,a9e5,aa29-aa2e,aa31-aa32,aa35-aa36,aa43,aa4c,aa7c,aab0,aab2-aab4,aab7-aab8,aabe-aabf,aac1,aaec-aaed,aaf6,abe5,abe8,abed,fb1e,fe00-fe0f,fe20-fe2f,feff,fff9-fffb,101fd,102e0,10376-1037a,10a01-10a03,10a05-10a06,10a0c-10a0f,10a38-10a3a,10a3f,10ae5-10ae6,10d24-10d27,10eab-10eac,10f46-10f50,11001,11038-11046,1107f-11081,110b3-110b6,110b9-110ba,110bd,110cd,11100-11102,11127-1112b,1112d-11134,11173,11180-11181,111b6-111be,111c9-111cc,111cf,1122f-11231,11234,11236-11237,1123e,112df,112e3-112ea,11300-11301,1133b-1133c,11340,11366-1136c,11370-11374,11438-1143f,11442-11444,11446,1145e,114b3-114b8,114ba,114bf-114c0,114c2-114c3,115b2-115b5,115bc-115bd,115bf-115c0,115dc-115dd,11633-1163a,1163d,1163f-11640,116ab,116ad,116b0-116b5,116b7,1171d-1171f,11722-11725,11727-1172b,1182f-11837,11839-1183a,1193b-1193c,1193e,11943,119d4-119d7,119da-119db,119e0,11a01-11a0a,11a33-11a38,11a3b-11a3e,11a47,11a51-11a56,11a59-11a5b,11a8a-11a96,11a98-11a99,11c30-11c36,11c38-11c3d,11c3f,11c92-11ca7,11caa-11cb0,11cb2-11cb3,11cb5-11cb6,11d31-11d36,11d3a,11d3c-11d3d,11d3f-11d45,11d47,11d90-11d91,11d95,11d97,11ef3-11ef4,13430-13438,16af0-16af4,16b30-16b36,16f4f,16f8f-16f92,16fe4,1bc9d-1bc9e,1bca0-1bca3,1d167-1d169,1d173-1d182,1d185-1d18b,1d1aa-1d1ad,1d242-1d244,1da00-1da36,1da3b-1da6c,1da75,1da84,1da9b-1da9f,1daa1-1daaf,1e000-1e006,1e008-1e018,1e01b-1e021,1e023-1e024,1e026-1e02a,1e130-1e136,1e2ec-1e2ef,1e8d0-1e8d6,1e944-1e94a,e0001,e0020-e007f,e0100-e01ef","wide":"378-379,380-383,38b,38d,3a2,530,557-558,58b-58c,590,5c8-5cf,5eb-5ee,5f5-5ff,61d,70e,74b-74c,7b2-7bf,7fb-7fc,82e-82f,83f,85c-85d,85f,86b-89f,8b5,8c8-8d2,984,98d-98e,991-992,9a9,9b1,9b3-9b5,9ba-9bb,9c5-9c6,9c9-9ca,9cf-9d6,9d8-9db,9de,9e4-9e5,9ff-a00,a04,a0b-a0e,a11-a12,a29,a31,a34,a37,a3a-a3b,a3d,a43-a46,a49-a4a,a4e-a50,a52-a58,a5d,a5f-a65,a77-a80,a84,a8e,a92,aa9,ab1,ab4,aba-abb,ac6,aca,ace-acf,ad1-adf,ae4-ae5,af2-af8,b00,b04,b0d-b0e,b11-b12,b29,b31,b34,b3a-b3b,b45-b46,b49-b4a,b4e-b54,b58-b5b,b5e,b64-b65,b78-b81,b84,b8b-b8d,b91,b96-b98,b9b,b9d,ba0-ba2,ba5-ba7,bab-bad,bba-bbd,bc3-bc5,bc9,bce-bcf,bd1-bd6,bd8-be5,bfb-bff,c0d,c11,c29,c3a-c3c,c45,c49,c4e-c54,c57,c5b-c5f,c64-c65,c70-c76,c8d,c91,ca9,cb4,cba-cbb,cc5,cc9,cce-cd4,cd7-cdd,cdf,ce4-ce5,cf0,cf3-cff,d0d,d11,d45,d49,d50-d53,d64-d65,d80,d84,d97-d99,db2,dbc,dbe-dbf,dc7-dc9,dcb-dce,dd5,dd7,de0-de5,df0-df1,df5-e00,e3b-e3e,e5c-e80,e83,e85,e8b,ea4,ea6,ebe-ebf,ec5,ec7,ece-ecf,eda-edb,ee0-eff,f48,f6d-f70,f98,fbd,fcd,fdb-fff,10c6,10c8-10cc,10ce-10cf,1100-115f,1249,124e-124f,1257,1259,125e-125f,1289,128e-128f,12b1,12b6-12b7,12bf,12c1,12c6-12c7,12d7,1311,1316-1317,135b-135c,137d-137f,139a-139f,13f6-13f7,13fe-13ff,169d-169f,16f9-16ff,170d,1715-171f,1737-173f,1754-175f,176d,1771,1774-177f,17de-17df,17ea-17ef,17fa-17ff,180f,181a-181f,1879-187f,18ab-18af,18f6-18ff,191f,192c-192f,193c-193f,1941-1943,196e-196f,1975-197f,19ac-19af,19ca-19cf,19db-19dd,1a1c-1a1d,1a5f,1a7d-1a7e,1a8a-1a8f,1a9a-1a9f,1aae-1aaf,1ac1-1aff,1b4c-1b4f,1b7d-1b7f,1bf4-1bfb,1c38-1c3a,1c4a-1c4c,1c89-1c8f,1cbb-1cbc,1cc8-1ccf,1cfb-1cff,1dfa,1f16-1f17,1f1e-1f1f,1f46-1f47,1f4e-1f4f,1f58,1f5a,1f5c,1f5e,1f7e-1f7f,1fb5,1fc5,1fd4-1fd5,1fdc,1ff0-1ff1,1ff5,1fff,2065,2072-2073,208f,209d-209f,20c0-20cf,20f1-20ff,218c-218f,231a-231b,2329-232a,23e9-23ec,23f0,23f3,2427-243f,244b-245f,25fd-25fe,2614-2615,2648-2653,267f,2693,26a1,26aa-26ab,26bd-26be,26c4-26c5,26ce,26d4,26ea,26f2-26f3,26f5,26fa,26fd,2705,270a-270b,2728,274c,274e,2753-2755,2757,2795-2797,27b0,27bf,2b1b-2b1c,2b50,2b55,2b74-2b75,2b96,2c2f,2c5f,2cf4-2cf8,2d26,2d28-2d2c,2d2e-2d2f,2d68-2d6e,2d71-2d7e,2d97-2d9f,2da7,2daf,2db7,2dbf,2dc7,2dcf,2dd7,2ddf,2e53-303e,3040-3247,3250-4dbf,4e00-a4cf,a62c-a63f,a6f8-a6ff,a7c0-a7c1,a7cb-a7f4,a82d-a82f,a83a-a83f,a878-a87f,a8c6-a8cd,a8da-a8df,a954-a95e,a960-a97f,a9ce,a9da-a9dd,a9ff,aa37-aa3f,aa4e-aa4f,aa5a-aa5b,aac3-aada,aaf7-ab00,ab07-ab08,ab0f-ab10,ab17-ab1f,ab27,ab2f,ab6c-ab6f,abee-abef,abfa-d7af,d7c7-d7ca,d7fc-d7ff,f900-faff,fb07-fb12,fb18-fb1c,fb37,fb3d,fb3f,fb42,fb45,fbc2-fbd2,fd40-fd4f,fd90-fd91,fdc8-fdef,fdfe-fdff,fe10-fe1f,fe30-fe6f,fe75,fefd-fefe,ff00-ff60,ffbf-ffc1,ffc8-ffc9,ffd0-ffd1,ffd8-ffd9,ffdd-ffe7,ffef-fff8,fffe-ffff,1000c,10027,1003b,1003e,1004e-1004f,1005e-1007f,100fb-100ff,10103-10106,10134-10136,1018f,1019d-1019f,101a1-101cf,101fe-1027f,1029d-1029f,102d1-102df,102fc-102ff,10324-1032c,1034b-1034f,1037b-1037f,1039e,103c4-103c7,103d6-103ff,1049e-1049f,104aa-104af,104d4-104d7,104fc-104ff,10528-1052f,10564-1056e,10570-105ff,10737-1073f,10756-1075f,10768-107ff,10806-10807,10809,10836,10839-1083b,1083d-1083e,10856,1089f-108a6,108b0-108df,108f3,108f6-108fa,1091c-1091e,1093a-1093e,10940-1097f,109b8-109bb,109d0-109d1,10a04,10a07-10a0b,10a14,10a18,10a36-10a37,10a3b-10a3e,10a49-10a4f,10a59-10a5f,10aa0-10abf,10ae7-10aea,10af7-10aff,10b36-10b38,10b56-10b57,10b73-10b77,10b92-10b98,10b9d-10ba8,10bb0-10bff,10c49-10c7f,10cb3-10cbf,10cf3-10cf9,10d28-10d2f,10d3a-10e5f,10e7f,10eaa,10eae-10eaf,10eb2-10eff,10f28-10f2f,10f5a-10faf,10fcc-10fdf,10ff7-10fff,1104e-11051,11070-1107e,110c2-110cc,110ce-110cf,110e9-110ef,110fa-110ff,11135,11148-1114f,11177-1117f,111e0,111f5-111ff,11212,1123f-1127f,11287,11289,1128e,1129e,112aa-112af,112eb-112ef,112fa-112ff,11304,1130d-1130e,11311-11312,11329,11331,11334,1133a,11345-11346,11349-1134a,1134e-1134f,11351-11356,11358-1135c,11364-11365,1136d-1136f,11375-113ff,1145c,11462-1147f,114c8-114cf,114da-1157f,115b6-115b7,115de-115ff,11645-1164f,1165a-1165f,1166d-1167f,116b9-116bf,116ca-116ff,1171b-1171c,1172c-1172f,11740-117ff,1183c-1189f,118f3-118fe,11907-11908,1190a-1190b,11914,11917,11936,11939-1193a,11947-1194f,1195a-1199f,119a8-119a9,119d8-119d9,119e5-119ff,11a48-11a4f,11aa3-11abf,11af9-11bff,11c09,11c37,11c46-11c4f,11c6d-11c6f,11c90-11c91,11ca8,11cb7-11cff,11d07,11d0a,11d37-11d39,11d3b,11d3e,11d48-11d4f,11d5a-11d5f,11d66,11d69,11d8f,11d92,11d99-11d9f,11daa-11edf,11ef9-11faf,11fb1-11fbf,11ff2-11ffe,1239a-123ff,1246f,12475-1247f,12544-12fff,1342f,13439-143ff,14647-167ff,16a39-16a3f,16a5f,16a6a-16a6d,16a70-16acf,16aee-16aef,16af6-16aff,16b46-16b4f,16b5a,16b62,16b78-16b7c,16b90-16e3f,16e9b-16eff,16f4b-16f4e,16f88-16f8e,16fa0-1bbff,1bc6b-1bc6f,1bc7d-1bc7f,1bc89-1bc8f,1bc9a-1bc9b,1bca4-1cfff,1d0f6-1d0ff,1d127-1d128,1d1e9-1d1ff,1d246-1d2df,1d2f4-1d2ff,1d357-1d35f,1d379-1d3ff,1d455,1d49d,1d4a0-1d4a1,1d4a3-1d4a4,1d4a7-1d4a8,1d4ad,1d4ba,1d4bc,1d4c4,1d506,1d50b-1d50c,1d515,1d51d,1d53a,1d53f,1d545,1d547-1d549,1d551,1d6a6-1d6a7,1d7cc-1d7cd,1da8c-1da9a,1daa0,1dab0-1dfff,1e007,1e019-1e01a,1e022,1e025,1e02b-1e0ff,1e12d-1e12f,1e13e-1e13f,1e14a-1e14d,1e150-1e2bf,1e2fa-1e2fe,1e300-1e7ff,1e8c5-1e8c6,1e8d7-1e8ff,1e94c-1e94f,1e95a-1e95d,1e960-1ec70,1ecb5-1ed00,1ed3e-1edff,1ee04,1ee20,1ee23,1ee25-1ee26,1ee28,1ee33,1ee38,1ee3a,1ee3c-1ee41,1ee43-1ee46,1ee48,1ee4a,1ee4c,1ee50,1ee53,1ee55-1ee56,1ee58,1ee5a,1ee5c,1ee5e,1ee60,1ee63,1ee65-1ee66,1ee6b,1ee73,1ee78,1ee7d,1ee7f,1ee8a,1ee9c-1eea0,1eea4,1eeaa,1eebc-1eeef,1eef2-1efff,1f004,1f02c-1f02f,1f094-1f09f,1f0af-1f0b0,1f0c0,1f0cf-1f0d0,1f0f6-1f0ff,1f18e,1f191-1f19a,1f1ae-1f1e5,1f200-1f320,1f32d-1f335,1f337-1f37c,1f37e-1f393,1f3a0-1f3ca,1f3cf-1f3d3,1f3e0-1f3f0,1f3f4,1f3f8-1f43e,1f440,1f442-1f4fc,1f4ff-1f53d,1f54b-1f54e,1f550-1f567,1f57a,1f595-1f596,1f5a4,1f5fb-1f64f,1f680-1f6c5,1f6cc,1f6d0-1f6d2,1f6d5-1f6df,1f6eb-1f6ef,1f6f4-1f6ff,1f774-1f77f,1f7d9-1f7ff,1f80c-1f80f,1f848-1f84f,1f85a-1f85f,1f888-1f88f,1f8ae-1f8af,1f8b2-1f8ff,1f90c-1f93a,1f93c-1f945,1f947-1f9ff,1fa54-1fa5f,1fa6e-1faff,1fb93,1fbcb-1fbef,1fbfa-e0000,e0002-e001f,e0080-e00ff,e01f0-effff,ffffe-fffff,10fffe-10ffff","rtl_ar":"620-64a,66e-66f,671-6d3,6d5,6e5-6e6,6ee-6ef,6fa-6fc,6ff,750-77f,8a0-8b4,8b6-8c7,fb50-fbb1,fbd3-fd3d,fd50-fd8f,fd92-fdc7,fdf0-fdfb,fe70-fe74,fe76-fefc,1ee00-1ee03,1ee05-1ee1f,1ee21-1ee22,1ee24,1ee27,1ee29-1ee32,1ee34-1ee37,1ee39,1ee3b,1ee42,1ee47,1ee49,1ee4b,1ee4d-1ee4f,1ee51-1ee52,1ee54,1ee57,1ee59,1ee5b,1ee5d,1ee5f,1ee61-1ee62,1ee64,1ee67-1ee6a,1ee6c-1ee72,1ee74-1ee77,1ee79-1ee7c,1ee7e,1ee80-1ee89,1ee8b-1ee9b,1eea1-1eea3,1eea5-1eea9,1eeab-1eebb","rtl_he":"5d0-5ea,5ef-5f2,fb1d,fb1f-fb28,fb2a-fb36,fb38-fb3c,fb3e,fb40-fb41,fb43-fb44,fb46-fb4f","rtl_und":"710,712-72f,74d-74f,780-7a5,7b1,7ca-7ea,7f4-7f5,7fa,800-815,81a,824,828,840-858,860-86a,10800-10805,10808,1080a-10835,10837-10838,1083c,1083f-10855,10860-10876,10880-1089e,108e0-108f2,108f4-108f5,10900-10915,10920-10939,10980-109b7,109be-109bf,10a00,10a10-10a13,10a15-10a17,10a19-10a35,10a60-10a7c,10a80-10a9c,10ac0-10ac7,10ac9-10ae4,10b00-10b35,10b40-10b55,10b60-10b72,10b80-10b91,10c00-10c48,10c80-10cb2,10cc0-10cf2,10d00-10d23,10e80-10ea9,10eb0-10eb1,10f00-10f1c,10f27,10f30-10f45,10fb0-10fc4,10fe0-10ff6,1e800-1e8c4,1e900-1e943,1e94b","nonprint":"0-1f,7f-a0,ad,378-379,380-383,38b,38d,3a2,530,557-558,58b-58c,590,5c8-5cf,5eb-5ee,5f5-605,61c-61d,6dd,70e-70f,74b-74c,7b2-7bf,7fb-7fc,82e-82f,83f,85c-85d,85f,86b-89f,8b5,8c8-8d2,8e2,984,98d-98e,991-992,9a9,9b1,9b3-9b5,9ba-9bb,9c5-9c6,9c9-9ca,9cf-9d6,9d8-9db,9de,9e4-9e5,9ff-a00,a04,a0b-a0e,a11-a12,a29,a31,a34,a37,a3a-a3b,a3d,a43-a46,a49-a4a,a4e-a50,a52-a58,a5d,a5f-a65,a77-a80,a84,a8e,a92,aa9,ab1,ab4,aba-abb,ac6,aca,ace-acf,ad1-adf,ae4-ae5,af2-af8,b00,b04,b0d-b0e,b11-b12,b29,b31,b34,b3a-b3b,b45-b46,b49-b4a,b4e-b54,b58-b5b,b5e,b64-b65,b78-b81,b84,b8b-b8d,b91,b96-b98,b9b,b9d,ba0-ba2,ba5-ba7,bab-bad,bba-bbd,bc3-bc5,bc9,bce-bcf,bd1-bd6,bd8-be5,bfb-bff,c0d,c11,c29,c3a-c3c,c45,c49,c4e-c54,c57,c5b-c5f,c64-c65,c70-c76,c8d,c91,ca9,cb4,cba-cbb,cc5,cc9,cce-cd4,cd7-cdd,cdf,ce4-ce5,cf0,cf3-cff,d0d,d11,d45,d49,d50-d53,d64-d65,d80,d84,d97-d99,db2,dbc,dbe-dbf,dc7-dc9,dcb-dce,dd5,dd7,de0-de5,df0-df1,df5-e00,e3b-e3e,e5c-e80,e83,e85,e8b,ea4,ea6,ebe-ebf,ec5,ec7,ece-ecf,eda-edb,ee0-eff,f48,f6d-f70,f98,fbd,fcd,fdb-fff,10c6,10c8-10cc,10ce-10cf,1249,124e-124f,1257,1259,125e-125f,1289,128e-128f,12b1,12b6-12b7,12bf,12c1,12c6-12c7,12d7,1311,1316-1317,135b-135c,137d-137f,139a-139f,13f6-13f7,13fe-13ff,1680,169d-169f,16f9-16ff,170d,1715-171f,1737-173f,1754-175f,176d,1771,1774-177f,17de-17df,17ea-17ef,17fa-17ff,180e-180f,181a-181f,1879-187f,18ab-18af,18f6-18ff,191f,192c-192f,193c-193f,1941-1943,196e-196f,1975-197f,19ac-19af,19ca-19cf,19db-19dd,1a1c-1a1d,1a5f,1a7d-1a7e,1a8a-1a8f,1a9a-1a9f,1aae-1aaf,1ac1-1aff,1b4c-1b4f,1b7d-1b7f,1bf4-1bfb,1c38-1c3a,1c4a-1c4c,1c89-1c8f,1cbb-1cbc,1cc8-1ccf,1cfb-1cff,1dfa,1f16-1f17,1f1e-1f1f,1f46-1f47,1f4e-1f4f,1f58,1f5a,1f5c,1f5e,1f7e-1f7f,1fb5,1fc5,1fd4-1fd5,1fdc,1ff0-1ff1,1ff5,1fff-200f,2028-202f,205f-206f,2072-2073,208f,209d-209f,20c0-20cf,20f1-20ff,218c-218f,2427-243f,244b-245f,2b74-2b75,2b96,2c2f,2c5f,2cf4-2cf8,2d26,2d28-2d2c,2d2e-2d2f,2d68-2d6e,2d71-2d7e,2d97-2d9f,2da7,2daf,2db7,2dbf,2dc7,2dcf,2dd7,2ddf,2e53-2e7f,2e9a,2ef4-2eff,2fd6-2fef,2ffc-3000,3040,3097-3098,3100-3104,3130,318f,31e4-31ef,321f,9ffd-9fff,a48d-a48f,a4c7-a4cf,a62c-a63f,a6f8-a6ff,a7c0-a7c1,a7cb-a7f4,a82d-a82f,a83a-a83f,a878-a87f,a8c6-a8cd,a8da-a8df,a954-a95e,a97d-a97f,a9ce,a9da-a9dd,a9ff,aa37-aa3f,aa4e-aa4f,aa5a-aa5b,aac3-aada,aaf7-ab00,ab07-ab08,ab0f-ab10,ab17-ab1f,ab27,ab2f,ab6c-ab6f,abee-abef,abfa-abff,d7a4-d7af,d7c7-d7ca,d7fc-f8ff,fa6e-fa6f,fada-faff,fb07-fb12,fb18-fb1c,fb37,fb3d,fb3f,fb42,fb45,fbc2-fbd2,fd40-fd4f,fd90-fd91,fdc8-fdef,fdfe-fdff,fe1a-fe1f,fe53,fe67,fe6c-fe6f,fe75,fefd-ff00,ffbf-ffc1,ffc8-ffc9,ffd0-ffd1,ffd8-ffd9,ffdd-ffdf,ffe7,ffef-fffb,fffe-ffff,1000c,10027,1003b,1003e,1004e-1004f,1005e-1007f,100fb-100ff,10103-10106,10134-10136,1018f,1019d-1019f,101a1-101cf,101fe-1027f,1029d-1029f,102d1-102df,102fc-102ff,10324-1032c,1034b-1034f,1037b-1037f,1039e,103c4-103c7,103d6-103ff,1049e-1049f,104aa-104af,104d4-104d7,104fc-104ff,10528-1052f,10564-1056e,10570-105ff,10737-1073f,10756-1075f,10768-107ff,10806-10807,10809,10836,10839-1083b,1083d-1083e,10856,1089f-108a6,108b0-108df,108f3,108f6-108fa,1091c-1091e,1093a-1093e,10940-1097f,109b8-109bb,109d0-109d1,10a04,10a07-10a0b,10a14,10a18,10a36-10a37,10a3b-10a3e,10a49-10a4f,10a59-10a5f,10aa0-10abf,10ae7-10aea,10af7-10aff,10b36-10b38,10b56-10b57,10b73-10b77,10b92-10b98,10b9d-10ba8,10bb0-10bff,10c49-10c7f,10cb3-10cbf,10cf3-10cf9,10d28-10d2f,10d3a-10e5f,10e7f,10eaa,10eae-10eaf,10eb2-10eff,10f28-10f2f,10f5a-10faf,10fcc-10fdf,10ff7-10fff,1104e-11051,11070-1107e,110bd,110c2-110cf,110e9-110ef,110fa-110ff,11135,11148-1114f,11177-1117f,111e0,111f5-111ff,11212,1123f-1127f,11287,11289,1128e,1129e,112aa-112af,112eb-112ef,112fa-112ff,11304,1130d-1130e,11311-11312,11329,11331,11334,1133a,11345-11346,11349-1134a,1134e-1134f,11351-11356,11358-1135c,11364-11365,1136d-1136f,11375-113ff,1145c,11462-1147f,114c8-114cf,114da-1157f,115b6-115b7,115de-115ff,11645-1164f,1165a-1165f,1166d-1167f,116b9-116bf,116ca-116ff,1171b-1171c,1172c-1172f,11740-117ff,1183c-1189f,118f3-118fe,11907-11908,1190a-1190b,11914,11917,11936,11939-1193a,11947-1194f,1195a-1199f,119a8-119a9,119d8-119d9,119e5-119ff,11a48-11a4f,11aa3-11abf,11af9-11bff,11c09,11c37,11c46-11c4f,11c6d-11c6f,11c90-11c91,11ca8,11cb7-11cff,11d07,11d0a,11d37-11d39,11d3b,11d3e,11d48-11d4f,11d5a-11d5f,11d66,11d69,11d8f,11d92,11d99-11d9f,11daa-11edf,11ef9-11faf,11fb1-11fbf,11ff2-11ffe,1239a-123ff,1246f,12475-1247f,12544-12fff,1342f-143ff,14647-167ff,16a39-16a3f,16a5f,16a6a-16a6d,16a70-16acf,16aee-16aef,16af6-16aff,16b46-16b4f,16b5a,16b62,16b78-16b7c,16b90-16e3f,16e9b-16eff,16f4b-16f4e,16f88-16f8e,16fa0-16fdf,16fe5-16fef,16ff2-16fff,187f8-187ff,18cd6-18cff,18d09-1afff,1b11f-1b14f,1b153-1b163,1b168-1b16f,1b2fc-1bbff,1bc6b-1bc6f,1bc7d-1bc7f,1bc89-1bc8f,1bc9a-1bc9b,1bca0-1cfff,1d0f6-1d0ff,1d127-1d128,1d173-1d17a,1d1e9-1d1ff,1d246-1d2df,1d2f4-1d2ff,1d357-1d35f,1d379-1d3ff,1d455,1d49d,1d4a0-1d4a1,1d4a3-1d4a4,1d4a7-1d4a8,1d4ad,1d4ba,1d4bc,1d4c4,1d506,1d50b-1d50c,1d515,1d51d,1d53a,1d53f,1d545,1d547-1d549,1d551,1d6a6-1d6a7,1d7cc-1d7cd,1da8c-1da9a,1daa0,1dab0-1dfff,1e007,1e019-1e01a,1e022,1e025,1e02b-1e0ff,1e12d-1e12f,1e13e-1e13f,1e14a-1e14d,1e150-1e2bf,1e2fa-1e2fe,1e300-1e7ff,1e8c5-1e8c6,1e8d7-1e8ff,1e94c-1e94f,1e95a-1e95d,1e960-1ec70,1ecb5-1ed00,1ed3e-1edff,1ee04,1ee20,1ee23,1ee25-1ee26,1ee28,1ee33,1ee38,1ee3a,1ee3c-1ee41,1ee43-1ee46,1ee48,1ee4a,1ee4c,1ee50,1ee53,1ee55-1ee56,1ee58,1ee5a,1ee5c,1ee5e,1ee60,1ee63,1ee65-1ee66,1ee6b,1ee73,1ee78,1ee7d,1ee7f,1ee8a,1ee9c-1eea0,1eea4,1eeaa,1eebc-1eeef,1eef2-1efff,1f02c-1f02f,1f094-1f09f,1f0af-1f0b0,1f0c0,1f0d0,1f0f6-1f0ff,1f1ae-1f1e5,1f203-1f20f,1f23c-1f23f,1f249-1f24f,1f252-1f25f,1f266-1f2ff,1f6d8-1f6df,1f6ed-1f6ef,1f6fd-1f6ff,1f774-1f77f,1f7d9-1f7df,1f7ec-1f7ff,1f80c-1f80f,1f848-1f84f,1f85a-1f85f,1f888-1f88f,1f8ae-1f8af,1f8b2-1f8ff,1f979,1f9cc,1fa54-1fa5f,1fa6e-1fa6f,1fa75-1fa77,1fa7b-1fa7f,1fa87-1fa8f,1faa9-1faaf,1fab7-1fabf,1fac3-1facf,1fad7-1faff,1fb93,1fbcb-1fbef,1fbfa-1ffff,2a6de-2a6ff,2b735-2b73f,2b81e-2b81f,2cea2-2ceaf,2ebe1-2f7ff,2fa1e-2ffff,3134b-e00ff,e01f0-10ffff"},"regexExtra":{"word_extra":"558,58b-58c,870-887,889-88f,8b5,8c8-8c9,c5c-c5d,cdc-cdd,170d,171f,1b4c,1c89-1c8a,208f,209d-209f,2c2f,2c5f,9ffd-9fff,a7c0-a7c1,a7cb-a7dd,a7e2,a7f1-a7f4,ab6c-ab6d,10570-1057a,1057c-1058a,1058c-10592,10594-10595,10597-105a1,105a3-105b1,105b3-105b9,105bb-105bc,105c0-105f3,10780-10785,10787-107b0,107b2-107bf,10940-10959,10d40-10d65,10d6f-10d85,10ec2-10ec7,10ed9-10eee,10f70-10f81,11071-11072,11075,1123f-11240,11380-11389,1138b,1138e,11390-113b5,113b7,113d1,113d3,116d0-116e3,11740-11746,11ab0-11abf,11b0a,11bc0-11be0,11bf0-11bf9,11db0-11ddb,11de0-11de9,11df1,11f02,11f04-11f10,11f12-11f33,11f50-11f59,1246f,12475-1247f,12550-12686,12f90-12ff0,1342f,13441-13446,13460-143fa,16100-1611d,16130-16139,16a70-16abe,16ac0-16ac9,16d40-16d6c,16d70-16d79,16ea0-16eb8,16ebb-16ed3,16ff2-16ff6,187f8-187ff,18cd6-18cda,18cff,18d09-18d20,18d80-18df2,18e00-19191,191a0-191d2,1aff0-1aff3,1aff5-1affb,1affd-1affe,1b11f-1b128,1b132,1b155,1b168,1ccf0-1ccf9,1d2c0-1d2d3,1d6a6,1df00-1df81,1df90-1df96,1dfcd-1dfff,1e030-1e06d,1e290-1e2ad,1e4d0-1e4eb,1e4f0-1e4f9,1e5d0-1e5ed,1e5f0-1e5fa,1e6c0-1e6de,1e6e0-1e6e2,1e6e4-1e6e5,1e6e7-1e6ed,1e6f0-1e6f4,1e6fe-1e6ff,1e7e0-1e7e6,1e7e8-1e7eb,1e7ed-1e7ee,1e7f0-1e7fe,2a6de-2a6df,2b735-2b73f,2b81e,2cea2-2cead,2ebf0-2ee5d,31350-33479,3d000-3fc3f","decimal_extra":"10d40-10d49,116d0-116e3,11bf0-11bf9,11de0-11de9,11f50-11f59,16130-16139,16ac0-16ac9,16d70-16d79,1ccf0-1ccf9,1e4f0-1e4f9,1e5f1-1e5fa"},"caseExceptions":{"lower":{"10570":"𐕰","10571":"𐕱","10572":"𐕲","10573":"𐕳","10574":"𐕴","10575":"𐕵","10576":"𐕶","10577":"𐕷","10578":"𐕸","10579":"𐕹","10580":"𐖀","10581":"𐖁","10582":"𐖂","10583":"𐖃","10584":"𐖄","10585":"𐖅","10586":"𐖆","10587":"𐖇","10588":"𐖈","10589":"𐖉","10590":"𐖐","10591":"𐖑","10592":"𐖒","10594":"𐖔","10595":"𐖕","1c89":"Ᲊ","2c2f":"Ⱟ","a7c0":"Ꟁ","a7cb":"Ɤ","a7cc":"Ꟍ","a7ce":"꟎","a7d0":"Ꟑ","a7d2":"꟒","a7d4":"꟔","a7d6":"Ꟗ","a7d8":"Ꟙ","a7da":"Ꟛ","a7dc":"Ƛ","a7dd":"꟝","a7e2":"꟢","ab6c":"꭬","ab6d":"꭭","1057a":"𐕺","1057c":"𐕼","1057d":"𐕽","1057e":"𐕾","1057f":"𐕿","1058a":"𐖊","1058c":"𐖌","1058d":"𐖍","1058e":"𐖎","1058f":"𐖏","10d50":"𐵐","10d51":"𐵑","10d52":"𐵒","10d53":"𐵓","10d54":"𐵔","10d55":"𐵕","10d56":"𐵖","10d57":"𐵗","10d58":"𐵘","10d59":"𐵙","10d5a":"𐵚","10d5b":"𐵛","10d5c":"𐵜","10d5d":"𐵝","10d5e":"𐵞","10d5f":"𐵟","10d60":"𐵠","10d61":"𐵡","10d62":"𐵢","10d63":"𐵣","10d64":"𐵤","10d65":"𐵥","16ea0":"𖺠","16ea1":"𖺡","16ea2":"𖺢","16ea3":"𖺣","16ea4":"𖺤","16ea5":"𖺥","16ea6":"𖺦","16ea7":"𖺧","16ea8":"𖺨","16ea9":"𖺩","16eaa":"𖺪","16eab":"𖺫","16eac":"𖺬","16ead":"𖺭","16eae":"𖺮","16eaf":"𖺯","16eb0":"𖺰","16eb1":"𖺱","16eb2":"𖺲","16eb3":"𖺳","16eb4":"𖺴","16eb5":"𖺵","16eb6":"𖺶","16eb7":"𖺷","16eb8":"𖺸","1df40":"𝽀","1df48":"𝽈","1df4a":"𝽊","1df4d":"𝽍","1df51":"𝽑","1df68":"𝽨","1df6a":"𝽪","1df6c":"𝽬","1df6e":"𝽮","1df72":"𝽲","1df74":"𝽴","1df76":"𝽶","1df78":"𝽸","1df7a":"𝽺","1df7c":"𝽼","1df7e":"𝽾"},"upper":{"264":"ɤ","277":"ɷ","10597":"𐖗","10598":"𐖘","10599":"𐖙","19b":"ƛ","27c":"ɼ","1c8a":"ᲊ","2c5f":"ⱟ","a7c1":"ꟁ","a7cd":"ꟍ","a7cf":"꟏","a7d1":"ꟑ","a7d3":"ꟓ","a7d5":"ꟕ","a7d7":"ꟗ","a7d9":"ꟙ","a7db":"ꟛ","ab4b":"ꭋ","ab4c":"ꭌ","1059a":"𐖚","1059b":"𐖛","1059c":"𐖜","1059d":"𐖝","1059e":"𐖞","1059f":"𐖟","105a0":"𐖠","105a1":"𐖡","105a3":"𐖣","105a4":"𐖤","105a5":"𐖥","105a6":"𐖦","105a7":"𐖧","105a8":"𐖨","105a9":"𐖩","105aa":"𐖪","105ab":"𐖫","105ac":"𐖬","105ad":"𐖭","105ae":"𐖮","105af":"𐖯","105b0":"𐖰","105b1":"𐖱","105b3":"𐖳","105b4":"𐖴","105b5":"𐖵","105b6":"𐖶","105b7":"𐖷","105b8":"𐖸","105b9":"𐖹","105bb":"𐖻","105bc":"𐖼","10d70":"𐵰","10d71":"𐵱","10d72":"𐵲","10d73":"𐵳","10d74":"𐵴","10d75":"𐵵","10d76":"𐵶","10d77":"𐵷","10d78":"𐵸","10d79":"𐵹","10d7a":"𐵺","10d7b":"𐵻","10d7c":"𐵼","10d7d":"𐵽","10d7e":"𐵾","10d7f":"𐵿","10d80":"𐶀","10d81":"𐶁","10d82":"𐶂","10d83":"𐶃","10d84":"𐶄","10d85":"𐶅","16ebb":"𖺻","16ebc":"𖺼","16ebd":"𖺽","16ebe":"𖺾","16ebf":"𖺿","16ec0":"𖻀","16ec1":"𖻁","16ec2":"𖻂","16ec3":"𖻃","16ec4":"𖻄","16ec5":"𖻅","16ec6":"𖻆","16ec7":"𖻇","16ec8":"𖻈","16ec9":"𖻉","16eca":"𖻊","16ecb":"𖻋","16ecc":"𖻌","16ecd":"𖻍","16ece":"𖻎","16ecf":"𖻏","16ed0":"𖻐","16ed1":"𖻑","16ed2":"𖻒","16ed3":"𖻓","1df41":"𝽁","1df49":"𝽉","1df4b":"𝽋","1df4e":"𝽎","1df52":"𝽒","1df69":"𝽩","1df6b":"𝽫","1df6d":"𝽭","1df6f":"𝽯","1df73":"𝽳","1df75":"𝽵","1df77":"𝽷","1df79":"𝽹","1df7b":"𝽻","1df7d":"𝽽","1df7f":"𝽿","1df95":"𝾕"},"casefold":{"149":"ʼn","345":"ι","390":"ΐ","587":"եւ","10570":"𐕰","10571":"𐕱","10572":"𐕲","10573":"𐕳","10574":"𐕴","10575":"𐕵","10576":"𐕶","10577":"𐕷","10578":"𐕸","10579":"𐕹","10580":"𐖀","10581":"𐖁","10582":"𐖂","10583":"𐖃","10584":"𐖄","10585":"𐖅","10586":"𐖆","10587":"𐖇","10588":"𐖈","10589":"𐖉","10590":"𐖐","10591":"𐖑","10592":"𐖒","10594":"𐖔","10595":"𐖕","b5":"μ","df":"ss","17f":"s","1f0":"ǰ","3b0":"ΰ","3c2":"σ","3d0":"β","3d1":"θ","3d5":"φ","3d6":"π","3f0":"κ","3f1":"ρ","3f5":"ε","13a0":"Ꭰ","13a1":"Ꭱ","13a2":"Ꭲ","13a3":"Ꭳ","13a4":"Ꭴ","13a5":"Ꭵ","13a6":"Ꭶ","13a7":"Ꭷ","13a8":"Ꭸ","13a9":"Ꭹ","13aa":"Ꭺ","13ab":"Ꭻ","13ac":"Ꭼ","13ad":"Ꭽ","13ae":"Ꭾ","13af":"Ꭿ","13b0":"Ꮀ","13b1":"Ꮁ","13b2":"Ꮂ","13b3":"Ꮃ","13b4":"Ꮄ","13b5":"Ꮅ","13b6":"Ꮆ","13b7":"Ꮇ","13b8":"Ꮈ","13b9":"Ꮉ","13ba":"Ꮊ","13bb":"Ꮋ","13bc":"Ꮌ","13bd":"Ꮍ","13be":"Ꮎ","13bf":"Ꮏ","13c0":"Ꮐ","13c1":"Ꮑ","13c2":"Ꮒ","13c3":"Ꮓ","13c4":"Ꮔ","13c5":"Ꮕ","13c6":"Ꮖ","13c7":"Ꮗ","13c8":"Ꮘ","13c9":"Ꮙ","13ca":"Ꮚ","13cb":"Ꮛ","13cc":"Ꮜ","13cd":"Ꮝ","13ce":"Ꮞ","13cf":"Ꮟ","13d0":"Ꮠ","13d1":"Ꮡ","13d2":"Ꮢ","13d3":"Ꮣ","13d4":"Ꮤ","13d5":"Ꮥ","13d6":"Ꮦ","13d7":"Ꮧ","13d8":"Ꮨ","13d9":"Ꮩ","13da":"Ꮪ","13db":"Ꮫ","13dc":"Ꮬ","13dd":"Ꮭ","13de":"Ꮮ","13df":"Ꮯ","13e0":"Ꮰ","13e1":"Ꮱ","13e2":"Ꮲ","13e3":"Ꮳ","13e4":"Ꮴ","13e5":"Ꮵ","13e6":"Ꮶ","13e7":"Ꮷ","13e8":"Ꮸ","13e9":"Ꮹ","13ea":"Ꮺ","13eb":"Ꮻ","13ec":"Ꮼ","13ed":"Ꮽ","13ee":"Ꮾ","13ef":"Ꮿ","13f0":"Ᏸ","13f1":"Ᏹ","13f2":"Ᏺ","13f3":"Ᏻ","13f4":"Ᏼ","13f5":"Ᏽ","13f8":"Ᏸ","13f9":"Ᏹ","13fa":"Ᏺ","13fb":"Ᏻ","13fc":"Ᏼ","13fd":"Ᏽ","1c80":"в","1c81":"д","1c82":"о","1c83":"с","1c84":"т","1c85":"т","1c86":"ъ","1c87":"ѣ","1c88":"ꙋ","1c89":"Ᲊ","1e96":"ẖ","1e97":"ẗ","1e98":"ẘ","1e99":"ẙ","1e9a":"aʾ","1e9b":"ṡ","1e9e":"ss","1f50":"ὐ","1f52":"ὒ","1f54":"ὔ","1f56":"ὖ","1f80":"ἀι","1f81":"ἁι","1f82":"ἂι","1f83":"ἃι","1f84":"ἄι","1f85":"ἅι","1f86":"ἆι","1f87":"ἇι","1f88":"ἀι","1f89":"ἁι","1f8a":"ἂι","1f8b":"ἃι","1f8c":"ἄι","1f8d":"ἅι","1f8e":"ἆι","1f8f":"ἇι","1f90":"ἠι","1f91":"ἡι","1f92":"ἢι","1f93":"ἣι","1f94":"ἤι","1f95":"ἥι","1f96":"ἦι","1f97":"ἧι","1f98":"ἠι","1f99":"ἡι","1f9a":"ἢι","1f9b":"ἣι","1f9c":"ἤι","1f9d":"ἥι","1f9e":"ἦι","1f9f":"ἧι","1fa0":"ὠι","1fa1":"ὡι","1fa2":"ὢι","1fa3":"ὣι","1fa4":"ὤι","1fa5":"ὥι","1fa6":"ὦι","1fa7":"ὧι","1fa8":"ὠι","1fa9":"ὡι","1faa":"ὢι","1fab":"ὣι","1fac":"ὤι","1fad":"ὥι","1fae":"ὦι","1faf":"ὧι","1fb2":"ὰι","1fb3":"αι","1fb4":"άι","1fb6":"ᾶ","1fb7":"ᾶι","1fbc":"αι","1fbe":"ι","1fc2":"ὴι","1fc3":"ηι","1fc4":"ήι","1fc6":"ῆ","1fc7":"ῆι","1fcc":"ηι","1fd2":"ῒ","1fd3":"ΐ","1fd6":"ῖ","1fd7":"ῗ","1fe2":"ῢ","1fe3":"ΰ","1fe4":"ῤ","1fe6":"ῦ","1fe7":"ῧ","1ff2":"ὼι","1ff3":"ωι","1ff4":"ώι","1ff6":"ῶ","1ff7":"ῶι","1ffc":"ωι","2c2f":"Ⱟ","a7c0":"Ꟁ","a7cb":"Ɤ","a7cc":"Ꟍ","a7ce":"꟎","a7d0":"Ꟑ","a7d2":"꟒","a7d4":"꟔","a7d6":"Ꟗ","a7d8":"Ꟙ","a7da":"Ꟛ","a7dc":"Ƛ","a7dd":"꟝","a7e2":"꟢","ab6c":"꭬","ab6d":"꭭","ab70":"Ꭰ","ab71":"Ꭱ","ab72":"Ꭲ","ab73":"Ꭳ","ab74":"Ꭴ","ab75":"Ꭵ","ab76":"Ꭶ","ab77":"Ꭷ","ab78":"Ꭸ","ab79":"Ꭹ","ab7a":"Ꭺ","ab7b":"Ꭻ","ab7c":"Ꭼ","ab7d":"Ꭽ","ab7e":"Ꭾ","ab7f":"Ꭿ","ab80":"Ꮀ","ab81":"Ꮁ","ab82":"Ꮂ","ab83":"Ꮃ","ab84":"Ꮄ","ab85":"Ꮅ","ab86":"Ꮆ","ab87":"Ꮇ","ab88":"Ꮈ","ab89":"Ꮉ","ab8a":"Ꮊ","ab8b":"Ꮋ","ab8c":"Ꮌ","ab8d":"Ꮍ","ab8e":"Ꮎ","ab8f":"Ꮏ","ab90":"Ꮐ","ab91":"Ꮑ","ab92":"Ꮒ","ab93":"Ꮓ","ab94":"Ꮔ","ab95":"Ꮕ","ab96":"Ꮖ","ab97":"Ꮗ","ab98":"Ꮘ","ab99":"Ꮙ","ab9a":"Ꮚ","ab9b":"Ꮛ","ab9c":"Ꮜ","ab9d":"Ꮝ","ab9e":"Ꮞ","ab9f":"Ꮟ","aba0":"Ꮠ","aba1":"Ꮡ","aba2":"Ꮢ","aba3":"Ꮣ","aba4":"Ꮤ","aba5":"Ꮥ","aba6":"Ꮦ","aba7":"Ꮧ","aba8":"Ꮨ","aba9":"Ꮩ","abaa":"Ꮪ","abab":"Ꮫ","abac":"Ꮬ","abad":"Ꮭ","abae":"Ꮮ","abaf":"Ꮯ","abb0":"Ꮰ","abb1":"Ꮱ","abb2":"Ꮲ","abb3":"Ꮳ","abb4":"Ꮴ","abb5":"Ꮵ","abb6":"Ꮶ","abb7":"Ꮷ","abb8":"Ꮸ","abb9":"Ꮹ","abba":"Ꮺ","abbb":"Ꮻ","abbc":"Ꮼ","abbd":"Ꮽ","abbe":"Ꮾ","abbf":"Ꮿ","fb00":"ff","fb01":"fi","fb02":"fl","fb03":"ffi","fb04":"ffl","fb05":"st","fb06":"st","fb13":"մն","fb14":"մե","fb15":"մի","fb16":"վն","fb17":"մխ","1057a":"𐕺","1057c":"𐕼","1057d":"𐕽","1057e":"𐕾","1057f":"𐕿","1058a":"𐖊","1058c":"𐖌","1058d":"𐖍","1058e":"𐖎","1058f":"𐖏","10d50":"𐵐","10d51":"𐵑","10d52":"𐵒","10d53":"𐵓","10d54":"𐵔","10d55":"𐵕","10d56":"𐵖","10d57":"𐵗","10d58":"𐵘","10d59":"𐵙","10d5a":"𐵚","10d5b":"𐵛","10d5c":"𐵜","10d5d":"𐵝","10d5e":"𐵞","10d5f":"𐵟","10d60":"𐵠","10d61":"𐵡","10d62":"𐵢","10d63":"𐵣","10d64":"𐵤","10d65":"𐵥","16ea0":"𖺠","16ea1":"𖺡","16ea2":"𖺢","16ea3":"𖺣","16ea4":"𖺤","16ea5":"𖺥","16ea6":"𖺦","16ea7":"𖺧","16ea8":"𖺨","16ea9":"𖺩","16eaa":"𖺪","16eab":"𖺫","16eac":"𖺬","16ead":"𖺭","16eae":"𖺮","16eaf":"𖺯","16eb0":"𖺰","16eb1":"𖺱","16eb2":"𖺲","16eb3":"𖺳","16eb4":"𖺴","16eb5":"𖺵","16eb6":"𖺶","16eb7":"𖺷","16eb8":"𖺸","1df40":"𝽀","1df48":"𝽈","1df4a":"𝽊","1df4d":"𝽍","1df51":"𝽑","1df68":"𝽨","1df6a":"𝽪","1df6c":"𝽬","1df6e":"𝽮","1df72":"𝽲","1df74":"𝽴","1df76":"𝽶","1df78":"𝽸","1df7a":"𝽺","1df7c":"𝽼","1df7e":"𝽾"},"title":{"264":"ɤ","277":"ɷ","587":"Եւ","10597":"𐖗","10598":"𐖘","10599":"𐖙","df":"Ss","19b":"ƛ","1c4":"ǅ","1c5":"ǅ","1c6":"ǅ","1c7":"ǈ","1c8":"ǈ","1c9":"ǈ","1ca":"ǋ","1cb":"ǋ","1cc":"ǋ","1f1":"ǲ","1f2":"ǲ","1f3":"ǲ","27c":"ɼ","10d0":"ა","10d1":"ბ","10d2":"გ","10d3":"დ","10d4":"ე","10d5":"ვ","10d6":"ზ","10d7":"თ","10d8":"ი","10d9":"კ","10da":"ლ","10db":"მ","10dc":"ნ","10dd":"ო","10de":"პ","10df":"ჟ","10e0":"რ","10e1":"ს","10e2":"ტ","10e3":"უ","10e4":"ფ","10e5":"ქ","10e6":"ღ","10e7":"ყ","10e8":"შ","10e9":"ჩ","10ea":"ც","10eb":"ძ","10ec":"წ","10ed":"ჭ","10ee":"ხ","10ef":"ჯ","10f0":"ჰ","10f1":"ჱ","10f2":"ჲ","10f3":"ჳ","10f4":"ჴ","10f5":"ჵ","10f6":"ჶ","10f7":"ჷ","10f8":"ჸ","10f9":"ჹ","10fa":"ჺ","10fd":"ჽ","10fe":"ჾ","10ff":"ჿ","1c8a":"ᲊ","1f80":"ᾈ","1f81":"ᾉ","1f82":"ᾊ","1f83":"ᾋ","1f84":"ᾌ","1f85":"ᾍ","1f86":"ᾎ","1f87":"ᾏ","1f88":"ᾈ","1f89":"ᾉ","1f8a":"ᾊ","1f8b":"ᾋ","1f8c":"ᾌ","1f8d":"ᾍ","1f8e":"ᾎ","1f8f":"ᾏ","1f90":"ᾘ","1f91":"ᾙ","1f92":"ᾚ","1f93":"ᾛ","1f94":"ᾜ","1f95":"ᾝ","1f96":"ᾞ","1f97":"ᾟ","1f98":"ᾘ","1f99":"ᾙ","1f9a":"ᾚ","1f9b":"ᾛ","1f9c":"ᾜ","1f9d":"ᾝ","1f9e":"ᾞ","1f9f":"ᾟ","1fa0":"ᾨ","1fa1":"ᾩ","1fa2":"ᾪ","1fa3":"ᾫ","1fa4":"ᾬ","1fa5":"ᾭ","1fa6":"ᾮ","1fa7":"ᾯ","1fa8":"ᾨ","1fa9":"ᾩ","1faa":"ᾪ","1fab":"ᾫ","1fac":"ᾬ","1fad":"ᾭ","1fae":"ᾮ","1faf":"ᾯ","1fb2":"Ὰͅ","1fb3":"ᾼ","1fb4":"Άͅ","1fb7":"ᾼ͂","1fbc":"ᾼ","1fc2":"Ὴͅ","1fc3":"ῌ","1fc4":"Ήͅ","1fc7":"ῌ͂","1fcc":"ῌ","1ff2":"Ὼͅ","1ff3":"ῼ","1ff4":"Ώͅ","1ff7":"ῼ͂","1ffc":"ῼ","2c5f":"ⱟ","a7c1":"ꟁ","a7cd":"ꟍ","a7cf":"꟏","a7d1":"ꟑ","a7d3":"ꟓ","a7d5":"ꟕ","a7d7":"ꟗ","a7d9":"ꟙ","a7db":"ꟛ","ab4b":"ꭋ","ab4c":"ꭌ","fb00":"Ff","fb01":"Fi","fb02":"Fl","fb03":"Ffi","fb04":"Ffl","fb05":"St","fb06":"St","fb13":"Մն","fb14":"Մե","fb15":"Մի","fb16":"Վն","fb17":"Մխ","1059a":"𐖚","1059b":"𐖛","1059c":"𐖜","1059d":"𐖝","1059e":"𐖞","1059f":"𐖟","105a0":"𐖠","105a1":"𐖡","105a3":"𐖣","105a4":"𐖤","105a5":"𐖥","105a6":"𐖦","105a7":"𐖧","105a8":"𐖨","105a9":"𐖩","105aa":"𐖪","105ab":"𐖫","105ac":"𐖬","105ad":"𐖭","105ae":"𐖮","105af":"𐖯","105b0":"𐖰","105b1":"𐖱","105b3":"𐖳","105b4":"𐖴","105b5":"𐖵","105b6":"𐖶","105b7":"𐖷","105b8":"𐖸","105b9":"𐖹","105bb":"𐖻","105bc":"𐖼","10d70":"𐵰","10d71":"𐵱","10d72":"𐵲","10d73":"𐵳","10d74":"𐵴","10d75":"𐵵","10d76":"𐵶","10d77":"𐵷","10d78":"𐵸","10d79":"𐵹","10d7a":"𐵺","10d7b":"𐵻","10d7c":"𐵼","10d7d":"𐵽","10d7e":"𐵾","10d7f":"𐵿","10d80":"𐶀","10d81":"𐶁","10d82":"𐶂","10d83":"𐶃","10d84":"𐶄","10d85":"𐶅","16ebb":"𖺻","16ebc":"𖺼","16ebd":"𖺽","16ebe":"𖺾","16ebf":"𖺿","16ec0":"𖻀","16ec1":"𖻁","16ec2":"𖻂","16ec3":"𖻃","16ec4":"𖻄","16ec5":"𖻅","16ec6":"𖻆","16ec7":"𖻇","16ec8":"𖻈","16ec9":"𖻉","16eca":"𖻊","16ecb":"𖻋","16ecc":"𖻌","16ecd":"𖻍","16ece":"𖻎","16ecf":"𖻏","16ed0":"𖻐","16ed1":"𖻑","16ed2":"𖻒","16ed3":"𖻓","1df41":"𝽁","1df49":"𝽉","1df4b":"𝽋","1df4e":"𝽎","1df52":"𝽒","1df69":"𝽩","1df6b":"𝽫","1df6d":"𝽭","1df6f":"𝽯","1df73":"𝽳","1df75":"𝽵","1df77":"𝽷","1df79":"𝽹","1df7b":"𝽻","1df7d":"𝽽","1df7f":"𝽿","1df95":"𝾕"}}};

