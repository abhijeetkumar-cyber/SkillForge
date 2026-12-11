#!/usr/bin/env node
// UI/UX Pro Max Core - BM25 search engine for UI/UX style guides
// JavaScript port of core.py (same names, same control flow, same results).

import { existsSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PyCsvError, PyUnicodeDecodeError, PyValueError, SequenceMatcher, isPyFloat, pyCasefold, pyCmp, pyFloat, pyInt,
  pyLen, pyLower, pyMax, pyPath, pyPathName, pyRe, pyReEscape, pyReadCsvDicts, pyRepr, pySorted, pySplit, pyStr,
  pyStrip, pyTruthy,
} from './py-compat.mjs';

// Python's OSError, raised when a data file keeps changing while it is read.
export class PyOSError extends Error {
  constructor(message) {
    super(message);
    this.name = 'OSError';
  }
}

// dict.get(key, default) on a CSV row or another plain object.
const _get = (obj, key, dflt = null) => (Object.hasOwn(obj, key) ? obj[key] : dflt);

// The (csv.Error, OSError, UnicodeDecodeError) exception group the Python code catches.
const _isReadError = (error) => error instanceof PyCsvError || error instanceof PyUnicodeDecodeError
  || error instanceof PyOSError || (error != null && typeof error.code === 'string' && error.syscall !== undefined);

// A trailing { name: value } object standing for Python keyword arguments.
const _isKwargs = (value) => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;

// a - b keeping Python's int/float result type (int - int is int, anything with a float is a float).
const _pySub = (a, b) => {
  const result = Number(a) - Number(b);
  return (isPyFloat(a) || isPyFloat(b)) && Number.isInteger(result) ? pyFloat(result) : result;
};

// ============ CONFIGURATION ============
export const DATA_DIR = pyPath(dirname(dirname(fileURLToPath(import.meta.url))), 'data');
export const MAX_RESULTS = 3;

// RTL compatibility levels carried by styles.csv and products.csv.
//   full    - direction-agnostic: survives mirroring unchanged
//   partial - mirrorable, but layout/motion needs per-component adjustments
//   caveats - the style or product encodes reading direction (kinetic
//             typography, LTR timelines, code/terminal surfaces, seat maps...)
export const RTL_LEVELS = ['full', 'partial', 'caveats'];
export const RTL_LEVEL_CHOICES = ['all', ...RTL_LEVELS];
export const RTL_DOMAINS = new Set(['style', 'product']);

export const CSV_CONFIG = {
  style: {
    file: 'styles.csv',
    search_cols: ['Style ID', 'Style Category', 'Aliases', 'Keywords', 'Best For', 'Type', 'AI Prompt Keywords'],
    output_cols: ['Style ID', 'Style Category', 'Aliases', 'Status', 'Parent Style ID', 'Preferred Mode', 'Type', 'Keywords', 'Primary Colors', 'Effects & Animation', 'Best For', 'Light Mode ✓', 'Dark Mode ✓', 'Performance', 'Accessibility', 'Framework Compatibility', 'Complexity', 'AI Prompt Keywords', 'CSS/Technical Keywords', 'Implementation Checklist', 'Design System Variables', 'rtl_level'],
  },
  color: {
    file: 'colors.csv',
    search_cols: ['Product Type', 'Notes'],
    output_cols: ['Product Type', 'Primary', 'On Primary', 'Secondary', 'On Secondary', 'Accent', 'On Accent', 'Background', 'Foreground', 'Card', 'Card Foreground', 'Muted', 'Muted Foreground', 'Border', 'Destructive', 'On Destructive', 'Ring', 'Notes'],
  },
  chart: {
    file: 'charts.csv',
    search_cols: ['Data Type', 'Keywords', 'Best Chart Type', 'When to Use', 'When NOT to Use', 'Accessibility Notes'],
    output_cols: ['Data Type', 'Keywords', 'Best Chart Type', 'Secondary Options', 'When to Use', 'When NOT to Use', 'Data Volume Threshold', 'Color Guidance', 'Accessibility Grade', 'Accessibility Risk', 'Accessibility Notes', 'A11y Fallback', 'Library Recommendation', 'Interactive Level'],
  },
  landing: {
    file: 'landing.csv',
    search_cols: ['Pattern ID', 'Pattern Name', 'Aliases', 'Keywords', 'Conversion Optimization', 'Section Order'],
    output_cols: ['Pattern ID', 'Pattern Name', 'Aliases', 'Keywords', 'Section Order', 'Primary CTA Placement', 'Color Strategy', 'Conversion Optimization'],
  },
  product: {
    file: 'products.csv',
    search_cols: ['Product Type', 'Keywords', 'Primary Style Recommendation', 'Key Considerations'],
    output_cols: ['Product Type', 'Keywords', 'Primary Style Recommendation', 'Secondary Styles', 'Landing Page Pattern', 'Dashboard Style (if applicable)', 'Color Palette Focus', 'rtl_level'],
  },
  ux: {
    file: 'ux-guidelines.csv',
    search_cols: ['Category', 'Issue', 'Description', 'Platform'],
    output_cols: ['Category', 'Issue', 'Platform', 'Description', 'Do', "Don't", 'Code Example Good', 'Code Example Bad', 'Severity'],
  },
  typography: {
    file: 'typography.csv',
    search_cols: ['Font Pairing Name', 'Category', 'Mood/Style Keywords', 'Best For', 'Heading Font', 'Body Font'],
    output_cols: ['Font Pairing Name', 'Category', 'Heading Font', 'Body Font', 'Mood/Style Keywords', 'Best For', 'Google Fonts URL', 'CSS Import', 'Tailwind Config', 'Notes'],
  },
  icons: {
    file: 'icons.csv',
    search_cols: ['Category', 'Icon Name', 'Keywords', 'Best For', 'Library'],
    output_cols: ['Category', 'Icon Name', 'Keywords', 'Library', 'Import Code', 'Usage', 'Best For', 'Style', 'Semantic Role', 'Allowed Contexts'],
  },
  gsap: {
    file: 'motion.csv',
    search_cols: ['Category', 'Intensity Tier', 'Keywords', 'Trigger'],
    output_cols: ['Category', 'Intensity Tier', 'Trigger', 'Duration', 'Easing', 'GSAP Snippet', 'Framework Notes', 'Do', "Don't", 'Performance Notes'],
  },
  react: {
    file: 'react-performance.csv',
    search_cols: ['Category', 'Issue', 'Keywords', 'Description'],
    output_cols: ['Category', 'Issue', 'Platform', 'Description', 'Do', "Don't", 'Code Example Good', 'Code Example Bad', 'Severity'],
  },
  web: {
    file: 'app-interface.csv',
    search_cols: ['Category', 'Issue', 'Keywords', 'Description'],
    output_cols: ['Category', 'Issue', 'Platform', 'Description', 'Do', "Don't", 'Code Example Good', 'Code Example Bad', 'Severity'],
  },
  'google-fonts': {
    file: 'google-fonts.csv',
    search_cols: ['Family', 'Category', 'Stroke', 'Classifications', 'Keywords', 'Subsets', 'Designers'],
    output_cols: ['Family', 'Category', 'Stroke', 'Classifications', 'Styles', 'Variable Axes', 'Subsets', 'Designers', 'Popularity Rank', 'Google Fonts URL'],
  },
};

// Output columns whose content (code samples, checklists) must never be
// hard-truncated for display -- truncating mid-snippet destroys the value.
export const UNTRUNCATED_COLS = new Set([
  'Code Example Good', 'Code Example Bad', 'Code Good', 'Code Bad',
  'Implementation Checklist', 'Design System Variables', 'CSS Import',
  'Tailwind Config', 'GSAP Snippet',
]);

export const STACK_CONFIG = {
  react: { file: 'stacks/react.csv' },
  nextjs: { file: 'stacks/nextjs.csv' },
  vue: { file: 'stacks/vue.csv' },
  svelte: { file: 'stacks/svelte.csv' },
  astro: { file: 'stacks/astro.csv' },
  swiftui: { file: 'stacks/swiftui.csv' },
  'react-native': { file: 'stacks/react-native.csv' },
  flutter: { file: 'stacks/flutter.csv' },
  nuxtjs: { file: 'stacks/nuxtjs.csv' },
  'nuxt-ui': { file: 'stacks/nuxt-ui.csv' },
  'html-tailwind': { file: 'stacks/html-tailwind.csv' },
  shadcn: { file: 'stacks/shadcn.csv' },
  'jetpack-compose': { file: 'stacks/jetpack-compose.csv' },
  threejs: { file: 'stacks/threejs.csv' },
  angular: { file: 'stacks/angular.csv' },
  laravel: { file: 'stacks/laravel.csv' },
  javafx: { file: 'stacks/javafx.csv' },
  wpf: { file: 'stacks/wpf.csv' },
  winui: { file: 'stacks/winui.csv' },
  avalonia: { file: 'stacks/avalonia.csv' },
  uno: { file: 'stacks/uno.csv' },
  uwp: { file: 'stacks/uwp.csv' },
  'pyside6-qss': { file: 'stacks/pyside6-qss.csv' },
};

// Common columns for all stacks
export const _STACK_COLS = {
  search_cols: ['Category', 'Guideline', 'Description', 'Do', "Don't",
    'Code Good', 'Code Bad'],
  output_cols: ['Category', 'Guideline', 'Description', 'Do', "Don't",
    'Code Good', 'Code Bad', 'Severity', 'Docs URL',
    'Applies To', 'Status', 'Verified At'],
};

export const WEB_STACK_CURRENT_MAJORS = {
  react: 19,
  nextjs: 16,
  vue: 3,
  svelte: 5,
  astro: 7,
  angular: 22,
  'html-tailwind': 4,
  nuxtjs: 4,
  'nuxt-ui': 4,
};
export const WEB_STACKS = new Set([...Object.keys(WEB_STACK_CURRENT_MAJORS), 'shadcn']);

// Version tuples are arrays.
export const STACK_CURRENT_VERSIONS = {
  ...Object.fromEntries(Object.entries(WEB_STACK_CURRENT_MAJORS).map(([stack, major]) => [stack, [major]])),
  'react-native': [0, 86],
  flutter: [3, 44],
  swiftui: [16],
  'jetpack-compose': [1, 11],
  avalonia: [12],
  winui: [3],
  javafx: [26],
  threejs: [0, 185],
  laravel: [13],
  'pyside6-qss': [6, 12],
};
export const LEGACY_ONLY_STACKS = new Set(['uwp']);
export const STACK_CURRENT_APPLICABILITY = {
  react: 'react 19.2.x',
  nextjs: 'nextjs 16.2',
  vue: 'vue 3.5.x',
  svelte: 'svelte 5',
  astro: 'astro 7.1.6',
  angular: 'angular 22.x',
  'html-tailwind': 'html-tailwind 4.3',
  shadcn: 'shadcn cli 4',
  nuxtjs: 'nuxtjs 4.5',
  'nuxt-ui': 'nuxt-ui 4.12.0',
  'react-native': 'react-native 0.86.x',
  flutter: 'flutter 3.44.x',
  swiftui: 'swiftui current',
  'jetpack-compose': 'jetpack-compose 1.11.4',
  avalonia: 'avalonia 12',
  uwp: 'uwp legacy',
  winui: 'winui current',
  wpf: 'wpf current',
  uno: 'uno current',
  javafx: 'javafx 26',
  threejs: 'threejs 0.185.1',
  laravel: 'laravel 13.x',
  'pyside6-qss': 'pyside6-qss 6.12',
};

export const _STACK_QUERY_NAMES = {
  react: String.raw`react`,
  nextjs: String.raw`next(?:\.js|js)?`,
  vue: String.raw`vue`,
  svelte: String.raw`svelte`,
  astro: String.raw`astro`,
  angular: String.raw`angular`,
  'html-tailwind': String.raw`tailwind(?:\s*css)?`,
  nuxtjs: String.raw`nuxt(?:\.js|js)?`,
  'nuxt-ui': String.raw`nuxt\s*ui`,
  'react-native': String.raw`react[\s-]*native`,
  flutter: String.raw`flutter`,
  swiftui: String.raw`(?:ios|swiftui\s+ios)`,
  'jetpack-compose': String.raw`(?:jetpack\s*)?compose`,
  avalonia: String.raw`avalonia`,
  winui: String.raw`winui`,
  javafx: String.raw`javafx`,
  threejs: String.raw`three(?:\.js|js)?`,
  laravel: String.raw`laravel`,
  'pyside6-qss': String.raw`(?:pyside6|pyqt6|qfluentwidgets|qt\s*qml)`,
};

export const AVAILABLE_STACKS = Object.keys(STACK_CONFIG);

export const _INDEX_VERSION = 2;
export const _SEARCH_CALIBRATION_VERSION = '2026-08-12-v1';

// Search calibration uses evidence coverage first; raw BM25 floors are kept
// domain-specific because corpora vary greatly in size and document length.
// Values are intentionally conservative and are measured by the calibration suite.
export const _DOMAIN_SCORE_FLOORS = {
  style: 4.3, landing: 4.0, product: 6.0, icons: 5.8,
  react: 3.3,
};
export const _SEARCH_THRESHOLDS = Object.fromEntries(Object.keys(CSV_CONFIG).map((domain) => [domain, {
  min_score: _get(_DOMAIN_SCORE_FLOORS, domain, 0.0),
  min_margin: 0.0,
  min_coverage: domain === 'landing' ? 0.5 : 0.0,
}]));
export const _STACK_THRESHOLD = { min_score: 3.6, min_margin: 0.0, min_coverage: 1 / 3 };
export const _NO_THRESHOLD = { min_score: 0.0, min_margin: 0.0, min_coverage: 0.0 };
export const _STYLE_IDENTITY_FIELDS = ['Style ID', 'Style Category', 'Aliases'];
export const _LANDING_IDENTITY_FIELDS = ['Pattern ID', 'Pattern Name', 'Aliases'];
const _noneMap = (terms) => Object.fromEntries(terms.map((term) => [term, null]));
export const _DOMAIN_QUERY_REWRITES = {
  color: _noneMap([
    'color', 'palette', 'hex', 'rgb', 'token', 'semantic',
    'destructive', 'muted', 'foreground']),
  landing: { testimonial: 'testimonials' },
  style: {
    css: null, implementation: null, variable: null,
    checklist: null, tailwind: null,
  },
  ux: {
    ux: 'accessibility', usability: 'accessibility',
    wcag: 'accessibility',
  },
  'google-fonts': { typography: 'font' },
  icons: { lucide: null, symbol: null, glyph: null, pictogram: null },
  gsap: {
    gsap: 'animation', quickto: null, scrolltrigger: 'scroll',
    'flip plugin': null, splittext: null,
  },
  react: {
    nextjs: 'react', usecallback: 'memoization',
    useeffect: 'effects',
  },
  web: {
    aria: 'accessibility', outline: 'focus',
    semantic: null, autocomplete: 'input', preconnect: null,
  },
};

// ============ TOKENIZATION ============
// Common two-letter/three-letter words that add noise without adding search
// signal. Deliberately short -- domain-relevant short tokens (ui, ux, ai,
// css, 3d, js, os, md, gsap) must stay searchable, which is why we don't
// filter purely by length.
export const _STOPWORDS = new Set([
  'to', 'in', 'on', 'at', 'is', 'of', 'by', 'or', 'an', 'if', 'no', 'so',
  'do', 'be', 'we', 'it', 'as', 'the', 'and', 'for', 'are', 'was',
]);

// Query/corpus normalization so common spelling variants match each other.
// Keep this a plain dict (stdlib only, no fuzzy-matching dependency).
export const _SYNONYMS = {
  'q&a': 'question answer',
  'e-commerce': 'ecommerce',
  'dark-mode': 'dark',
  darkmode: 'dark',
  'light-mode': 'light',
  lightmode: 'light',
  a11y: 'accessibility',
  nav: 'navigation',
  'sign-up': 'signup',
  'log-in': 'login',
  colour: 'color',
  colours: 'colors',
  customisation: 'customization',
  organisation: 'organization',
  behaviour: 'behavior',
  'ux/ui': 'ux ui',
  // Arabic & MENA bilingual domain/style/product synonyms
  'تداول': 'trading crypto fintech',
  'مالية': 'fintech finance banking',
  'مالي': 'fintech finance banking',
  'بنك': 'banking fintech finance',
  'مصرف': 'banking fintech finance',
  'ذكاء اصطناعي': 'ai artificial intelligence',
  'عيادة': 'healthcare medical clinic',
  'طبي': 'healthcare medical clinic',
  'طبية': 'healthcare medical clinic',
  'مستشفى': 'healthcare hospital medical',
  'متجر': 'ecommerce store shopping',
  'تجارة إلكترونية': 'ecommerce shopping retail',
  'لوحة تحكم': 'dashboard analytics saas',
  'تحليلات': 'analytics dashboard data',
  'عقارات': 'real estate property',
  'تعليم': 'education learning course',
  'أكاديمية': 'education learning academy',
  'تدريب': 'education learning training',
  'فندق': 'hotel hospitality booking',
  'سياحة': 'travel hospitality booking',
  'مطعم': 'restaurant food delivery',
  'أمن سيبراني': 'cybersecurity security',
  'ألعاب': 'gaming game',
  'معرض أعمال': 'portfolio agency creative',
  'داكن': 'dark mode',
  'مظلم': 'dark mode',
  'زجاجي': 'glassmorphism glass',
  'بسيط': 'minimalism clean',
  // Chinese & Japanese high-signal product/UI aliases
  '电子商务': 'ecommerce store shopping retail',
  '电商': 'ecommerce store shopping retail',
  '网店': 'ecommerce store shopping retail',
  '商城': 'ecommerce store shopping retail',
  '分析仪表盘': 'analytics dashboard kpi metric',
  '数据分析': 'analytics dashboard data metric',
  '仪表盘': 'dashboard analytics saas',
  '管理后台': 'admin dashboard panel saas',
  '后台管理': 'admin dashboard panel saas',
  '金融科技': 'fintech finance banking',
  '金融': 'fintech finance banking',
  '银行': 'banking fintech finance',
  '医疗': 'healthcare medical clinic',
  '诊所': 'healthcare medical clinic',
  '医院': 'healthcare hospital medical',
  '在线教育': 'education learning course',
  '教育': 'education learning course',
  '人工智能': 'ai artificial intelligence chatbot',
  '聊天机器人': 'ai chatbot automation',
  '社交媒体': 'social media community app',
  '房地产': 'real estate property housing',
  '房产': 'real estate property housing',
  '旅游': 'travel tourism booking hotel',
  '酒店': 'hotel hospitality booking',
  '餐饮': 'restaurant food delivery menu',
  '餐厅': 'restaurant food delivery menu',
  '外卖': 'restaurant food delivery order',
  '健身': 'fitness gym workout health',
  '游戏': 'gaming esports game',
  '作品集': 'portfolio personal showcase creative',
  '网络安全': 'cybersecurity security',
  '项目管理': 'productivity project task workflow',
  '知识库': 'knowledge base documentation',
  '美容': 'beauty spa salon wellness',
  // Traditional Chinese (Taiwan / Hong Kong) spellings and regional terms
  '電子商務': 'ecommerce store shopping retail',
  '電商': 'ecommerce store shopping retail',
  '網店': 'ecommerce store shopping retail',
  '網購': 'ecommerce store shopping retail',
  '購物網站': 'ecommerce store shopping retail',
  '分析儀表板': 'analytics dashboard kpi metric',
  '數據分析': 'analytics dashboard data metric',
  '資料分析': 'analytics dashboard data metric',
  '儀表板': 'dashboard analytics saas',
  '儀表盤': 'dashboard analytics saas',
  '管理後台': 'admin dashboard panel saas',
  '後台管理': 'admin dashboard panel saas',
  '醫療': 'healthcare medical clinic',
  '診所': 'healthcare medical clinic',
  '醫院': 'healthcare hospital medical',
  '線上教育': 'education learning course',
  '線上課程': 'education learning course',
  '人工智慧': 'ai artificial intelligence chatbot',
  '聊天機器人': 'ai chatbot automation',
  '社群媒體': 'social media community app',
  '社交媒體': 'social media community app',
  '房地產': 'real estate property housing',
  '房產': 'real estate property housing',
  '旅遊': 'travel tourism booking hotel',
  '飯店': 'hotel hospitality booking',
  '餐廳': 'restaurant food delivery menu',
  '外送': 'restaurant food delivery order',
  '遊戲': 'gaming esports game',
  '資安': 'cybersecurity security',
  '網路安全': 'cybersecurity security',
  '資訊安全': 'cybersecurity security',
  '專案管理': 'productivity project task workflow',
  '知識庫': 'knowledge base documentation',
  // Script names, so "繁體中文網站" / "简体中文" reach the Chinese font pairings
  '繁體中文': 'chinese traditional',
  '正體中文': 'chinese traditional',
  '繁体中文': 'chinese traditional',
  '简体中文': 'chinese simplified',
  '簡體中文': 'chinese simplified',
  'ecサイト': 'ecommerce store shopping retail',
  'ネットショップ': 'ecommerce store shopping retail',
  '通販': 'ecommerce store shopping retail',
  '分析ダッシュボード': 'analytics dashboard kpi metric',
  'ダッシュボード': 'dashboard analytics saas',
  '管理画面': 'admin dashboard panel saas',
  'フィンテック': 'fintech finance banking',
  '銀行': 'banking fintech finance',
  'クリニック': 'healthcare medical clinic',
  'ヘルスケア': 'healthcare health medical app',
  '不動産': 'real estate property housing',
  '旅行': 'travel tourism booking hotel',
  'ホテル': 'hotel hospitality booking',
  'レストラン': 'restaurant food delivery menu',
  '飲食店': 'restaurant food delivery menu',
  'フィットネス': 'fitness gym workout health',
  'ゲーム': 'gaming esports game',
  'ポートフォリオ': 'portfolio personal showcase creative',
  'チャットボット': 'ai chatbot automation',
  'ソーシャルメディア': 'social media community app',
  'プロジェクト管理': 'productivity project task workflow',
};

// Arabic-scoped diacritics (harakat/tashkeel) and tatweel; no-op on non-Arabic text.
export const _ARABIC_DIACRITICS_RE = pyRe(String.raw`[ؗ-ًؚ-ْـ]`);
// Covers BMP CJK ideographs and Japanese kana only; Ext-B+ ideographs fall back to the default \w boundary path.
export const _CJK_CHAR_RE = pyRe(String.raw`[぀-ヿ㐀-䶿一-鿿]`);
export const _ASCII_WORD_RE = pyRe('[A-Za-z0-9_]');

// Build boundary-aware regex and replacement string for a synonym entry.
export function _synonym_rule(variant, canonical) {
  if (_CJK_CHAR_RE.search(variant)) {
    const chars = Array.from(variant);
    const left = _ASCII_WORD_RE.match(chars[0]) ? '(?<![A-Za-z0-9_])' : '';
    const right = _ASCII_WORD_RE.match(chars[chars.length - 1]) ? '(?![A-Za-z0-9_])' : '';
    const pattern_str = `${left}${pyReEscape(variant)}${right}`;
    return [pattern_str, ` ${canonical} `];
  }
  return [String.raw`(?<!\w)` + pyReEscape(variant) + String.raw`(?!\w)`, canonical];
}

export const _SORTED_SYNONYMS = pySorted(Object.entries(_SYNONYMS), (item) => pyLen(item[0]), true);
export const _SYNONYM_RULES = _SORTED_SYNONYMS.map(([variant, canonical]) => {
  const [pattern_str, replacement] = _synonym_rule(variant, canonical);
  return [pyRe(pattern_str, 'i'), replacement];
});

export const _SYNONYM_CANDIDATE_RE = pyRe(
  '(?:' + _SORTED_SYNONYMS.map(([variant, canonical]) => _synonym_rule(variant, canonical)[0]).join('|') + ')',
  'i',
);

// Apply Arabic diacritic stripping and longest-first synonym substitution at token boundaries.
export function _normalize(text) {
  let normalized = _ARABIC_DIACRITICS_RE.sub('', pyStr(text));
  if (!_SYNONYM_CANDIDATE_RE.search(normalized)) {
    return normalized;
  }
  for (const [pattern, canonical] of _SYNONYM_RULES) {
    normalized = pattern.sub(canonical, normalized);
  }
  return normalized;
}

// ============ BM25 IMPLEMENTATION ============
const _PUNCT_RE = pyRe(String.raw`[^\w\s]`);

// math.log(x): CPython calls the C library's log(), which is (almost always) correctly rounded.
// V8's Math.log differs from it in the last bit for ~7% of BM25 idf arguments, so this computes
// the correctly rounded natural log with 160-bit fixed-point BigInt arithmetic:
// log(M * 2^k) = k*ln2 + 2*atanh((M - D) / (M + D)), with D chosen so |(M-D)/(M+D)| <= 0.172.
const _LOG_BITS = 160n;
const _atanhFixed = (num, den) => {
  if (num < 0n) return -_atanhFixed(-num, den);
  const s = (num << _LOG_BITS) / den;
  const s2 = (s * s) >> _LOG_BITS;
  let term = s;
  let sum = 0n;
  for (let k = 1n; term !== 0n; k += 2n) {
    sum += term / k;
    term = (term * s2) >> _LOG_BITS;
  }
  return sum;
};
const _LN2_FIXED = 2n * _atanhFixed(1n, 3n);
const _SQRT2_MANTISSA = 6369051672525773n; // floor(sqrt(2) * 2^52)
const _logView = new DataView(new ArrayBuffer(8));
const _logMemo = new Map();
export function _log(x) {
  if (!(x > 0) || x === Infinity) return Math.log(x);
  const memo = _logMemo.get(x);
  if (memo !== undefined) return memo;
  _logView.setFloat64(0, x);
  const hi = _logView.getUint32(0);
  let biased = (hi >>> 20) & 0x7ff;
  let mantissa = (BigInt(hi & 0xfffff) << 32n) | BigInt(_logView.getUint32(4));
  if (biased === 0) {
    // Subnormal: shift the mantissa up to 53 bits.
    let shift = 0;
    while (mantissa < (1n << 52n)) {
      mantissa <<= 1n;
      shift += 1;
    }
    biased = 1 - shift;
  } else {
    mantissa |= 1n << 52n;
  }
  let k = BigInt(biased - 1023);
  let d = 1n << 52n;
  if (mantissa > _SQRT2_MANTISSA) {
    d = 1n << 53n;
    k += 1n;
  }
  const fixed = k * _LN2_FIXED + 2n * _atanhFixed(mantissa - d, mantissa + d);
  // Number() rounds the BigInt to nearest even; the power-of-two scale is exact.
  const result = Number(fixed) * 2 ** -160;
  if (_logMemo.size < 100000) _logMemo.set(x, result);
  return result;
}

// BM25 ranking algorithm for text search.
// idf, doc_freqs and the per-doc term frequencies are Maps (tokens such as "16" would reorder in a plain object).
// Scores are JS numbers; a whole-number Python float score (0.0) is a PyFloat, an untouched int score stays 0.
export class BM25 {
  constructor(k1 = 1.5, b = 0.75) {
    this.k1 = k1;
    this.b = b;
    this.corpus = [];
    this.doc_lengths = [];
    this.avgdl = 0;
    this.idf = new Map();
    this.doc_freqs = new Map();
    this.N = 0;
    this._term_freqs = []; // precomputed per-doc term frequencies
  }

  // Lowercase, normalize synonyms, split, remove punctuation, filter stopwords
  tokenize(text) {
    text = _normalize(pyLower(pyStr(text)));
    text = _PUNCT_RE.sub(' ', text);
    return pySplit(text).filter((w) => pyLen(w) >= 2 && !_STOPWORDS.has(w));
  }

  // Build BM25 index from documents
  fit(documents) {
    this.corpus = Array.from(documents, (doc) => this.tokenize(doc));
    this.N = this.corpus.length;
    if (this.N === 0) {
      return;
    }
    this.doc_lengths = this.corpus.map((doc) => doc.length);
    this.avgdl = this.doc_lengths.reduce((a, b) => a + b, 0) / this.N || 1.0;

    this._term_freqs = [];
    for (const doc of this.corpus) {
      const tf = new Map();
      for (const word of doc) {
        tf.set(word, (tf.get(word) ?? 0) + 1);
      }
      this._term_freqs.push(tf);
      for (const word of tf.keys()) {
        this.doc_freqs.set(word, (this.doc_freqs.get(word) ?? 0) + 1);
      }
    }

    for (const [word, freq] of this.doc_freqs) {
      this.idf.set(word, _log((this.N - freq + 0.5) / (freq + 0.5) + 1));
    }
  }

  // Score all documents against query
  score(query) {
    const query_tokens = this.tokenize(query);
    const scores = [];

    for (let idx = 0; idx < this.N; idx += 1) {
      let score = 0;
      let isFloat = false;
      const doc_len = this.doc_lengths[idx];
      const term_freqs = this._term_freqs[idx];

      for (const token of query_tokens) {
        if (this.idf.has(token)) {
          const tf = term_freqs.get(token) ?? 0;
          const idf = this.idf.get(token);
          const numerator = tf * (this.k1 + 1);
          const denominator = tf + this.k1 * (1 - this.b + this.b * doc_len / this.avgdl);
          score += idf * numerator / denominator;
          isFloat = true;
        }
      }

      scores.push([idx, isFloat && Number.isInteger(score) ? pyFloat(score) : score]);
    }

    return pySorted(scores, (x) => x[1], true);
  }

  // All indexed terms, for suggestion/typo-recovery purposes.
  vocabulary() {
    return [...this.idf.keys()];
  }
}

// ============ CSV / INDEX CACHE ============
// Data files are small and reused across multiple domain searches within a
// single --design-system run; avoid re-reading + re-indexing the same file
// repeatedly in one process.
export const _csv_cache = new Map(); // filepath -> [signature, rows]
export const _bm25_cache = new Map(); // (path, fields, scorer version) -> [file signature, index]

// (st_mtime_ns, st_size) as one comparable string.
export function _file_signature(filepath) {
  const stat = statSync(filepath, { bigint: true });
  return `${stat.mtimeNs}:${stat.size}`;
}

// Return rows and the verified signature of the bytes they came from.
export function _load_csv_snapshot(filepath, attempts = 3) {
  const signature = _file_signature(filepath);
  const cached = _csv_cache.get(filepath);
  if (cached && cached[0] === signature) {
    return [cached[1], signature];
  }

  for (let i = 0; i < attempts; i += 1) {
    const before = _file_signature(filepath);
    const rows = pyReadCsvDicts(filepath);
    const after = _file_signature(filepath);
    if (before === after) {
      _csv_cache.set(filepath, [after, rows]);
      return [rows, after];
    }
  }
  throw new PyOSError(`File changed while reading: ${filepath}`);
}

// Load CSV rows from a stable, signature-verified snapshot.
export function _load_csv(filepath) {
  return _load_csv_snapshot(filepath)[0];
}

// Fitted index with cache identity covering fields and scorer version.
export function _get_bm25(filepath, search_cols, data, signature = null, cache_variant = '') {
  const key = JSON.stringify([filepath, [...search_cols], _INDEX_VERSION, cache_variant]);
  if (signature === null || signature === undefined) {
    const cached_rows = _csv_cache.get(filepath);
    signature = (cached_rows && cached_rows[1] === data
      ? cached_rows[0] : _file_signature(filepath));
  }
  const cached = _bm25_cache.get(key);
  if (cached && cached[0] === signature) {
    return cached[1];
  }

  const documents = data.map((row) => search_cols.map((column) => pyStr(_get(row, column, ''))).join(' '));
  const index = new BM25();
  index.fit(documents);
  _bm25_cache.set(key, [signature, index]);
  return index;
}

// ============ SEARCH FUNCTIONS ============
export function _query_coverage(index, query) {
  const tokens = new Set(index.tokenize(query));
  if (tokens.size === 0) {
    return pyFloat(0.0);
  }
  const vocabulary = new Set(index.vocabulary());
  let hits = 0;
  for (const token of tokens) if (vocabulary.has(token)) hits += 1;
  const result = hits / tokens.size;
  return Number.isInteger(result) ? pyFloat(result) : result;
}

const _HEX6_RE = pyRe('#[0-9a-fA-F]{6}');

// Calibrated search returning results, index, and internal diagnostics.
//
// row_filter drops rows before the index is fitted (corpus-level exclusion,
// e.g. inactive styles). ranked_filter drops rows after scoring but before
// max_results truncation, so a metadata filter cannot mask matching rows or
// shift the fitted corpus.
// Returns [results, index, diagnostic].
export function _search_csv_detailed(filepath, search_cols, output_cols, query, max_results,
  threshold = null, routing_domain = null, row_filter = null,
  ranked_filter = null, cache_variant = '') {
  if (!existsSync(filepath)) {
    return [[], null, { reason: 'missing-file' }];
  }

  let data;
  let signature;
  try {
    [data, signature] = _load_csv_snapshot(filepath);
  } catch (error) {
    if (!_isReadError(error)) throw error;
    return [[], null, {
      reason: 'read-error',
      error: `Unable to read search data: ${pyPathName(filepath)}`,
    }];
  }

  if (data.length === 0) {
    return [[], null, { reason: 'empty-data' }];
  }

  if (row_filter !== null && row_filter !== undefined) {
    data = data.filter((row) => row_filter(row));
    if (data.length === 0) {
      return [[], null, { reason: 'empty-data' }];
    }
  }

  if (routing_domain === 'color' && _HEX6_RE.fullmatch(pyStrip(query))) {
    const hex_value = pyLower(pyStrip(query));
    const color_columns = output_cols.filter((col) => col !== 'Product Type' && col !== 'Notes');
    const results = [];
    for (const row of data) {
      if (results.length >= max_results) break;
      if (color_columns.some((col) => pyLower(pyStrip(_get(row, col) || '')) === hex_value)) {
        results.push(_project_row(row, output_cols));
      }
    }
    const reason = results.length ? 'exact-color' : 'no-exact-color';
    const diagnostic = _exact_match_diagnostic(query, reason);
    if (results.length === 0) {
      Object.assign(diagnostic, { abstained: true, token_coverage: pyFloat(0.0) });
    }
    return [results, null, diagnostic];
  }

  const bm25 = _get_bm25(filepath, search_cols, data, signature, cache_variant);
  const [search_query, rewrites] = _rewrite_query_for_domain(query, routing_domain, bm25);
  let ranked = bm25.score(search_query);
  if (ranked_filter !== null && ranked_filter !== undefined) {
    ranked = ranked.filter(([idx]) => ranked_filter(data[idx]));
  }
  threshold = pyTruthy(threshold) ? threshold : _NO_THRESHOLD;
  const top_score = ranked.length ? ranked[0][1] : pyFloat(0.0);
  const runner_up_score = ranked.length > 1 ? ranked[1][1] : pyFloat(0.0);
  const coverage = _query_coverage(bm25, search_query);
  const abstain = (top_score <= threshold.min_score
    || coverage < threshold.min_coverage
    || (threshold.min_margin > 0
      && _pySub(top_score, runner_up_score) < threshold.min_margin));

  const results = [];
  if (!abstain) {
    for (const [idx, score] of ranked.slice(0, max_results)) {
      if (score <= 0) {
        continue;
      }
      const row = data[idx];
      const projected = {};
      for (const col of output_cols) if (Object.hasOwn(row, col)) projected[col] = _get(row, col, '');
      results.push(projected);
    }
  }

  const diagnostic = {
    normalized_query: _normalize(query), search_query,
    query_rewrites: rewrites, top_score,
    runner_up_score, margin: _pySub(top_score, runner_up_score),
    token_coverage: coverage, abstained: abstain,
    calibration_version: _SEARCH_CALIBRATION_VERSION,
    reason: abstain ? 'low-confidence' : 'matched',
  };
  return [results, bm25, diagnostic];
}

// Backward-compatible internal search tuple used by existing callers/tests.
export function _search_csv(filepath, search_cols, output_cols, query, max_results) {
  const [results, index] = _search_csv_detailed(
    filepath, search_cols, output_cols, query, max_results);
  return [results, index];
}

export function _passes_threshold(index, query, threshold) {
  const ranked = index.score(query);
  const top_score = ranked.length ? ranked[0][1] : 0.0;
  const runner_up_score = ranked.length > 1 ? ranked[1][1] : 0.0;
  return (top_score > threshold.min_score
    && _query_coverage(index, query) >= threshold.min_coverage
    && (threshold.min_margin <= 0
      || top_score - runner_up_score >= threshold.min_margin));
}

// Nearest known vocabulary terms for a query that returned 0 hits,
// so the caller can retry instead of silently reporting nothing.
export function _suggest_terms(bm25, query, limit = 6, threshold = null) {
  if (bm25 === null || bm25 === undefined) {
    return [];
  }
  const query_tokens = new Set(bm25.tokenize(query));
  if (query_tokens.size === 0) {
    return [];
  }

  const candidates = [];
  for (const term of bm25.vocabulary()) {
    if (query_tokens.has(term)) {
      continue;
    }
    const similarity = pyMax(Array.from(query_tokens, (token) => new SequenceMatcher(null, token, term).ratio()));
    if (similarity >= 0.72
        && (threshold === null || threshold === undefined || _passes_threshold(bm25, term, threshold))) {
      candidates.push([-similarity, -(bm25.doc_freqs.get(term) ?? 0), term]);
    }
  }
  return pySorted(candidates).slice(0, limit).map(([, , term]) => term);
}

// Suggest complete public identities so a retry can bypass score thresholds.
export function _suggest_identities(rows, query, fields, limit = 6) {
  const tokenizer = new BM25();
  const query_tokens = new Set(tokenizer.tokenize(query));
  if (query_tokens.size === 0) {
    return [];
  }
  const candidates = [];
  for (const row of rows) {
    for (const identity of _row_identities(row, fields)) {
      const identity_tokens = new Set(tokenizer.tokenize(identity));
      if (identity_tokens.size === 0) {
        continue;
      }
      const ratios = [];
      for (const source of query_tokens) {
        for (const target of identity_tokens) {
          ratios.push(new SequenceMatcher(null, source, target).ratio());
        }
      }
      const similarity = pyMax(ratios);
      if (similarity >= 0.72 && pyCasefold(identity) !== pyCasefold(pyStrip(pyStr(query)))) {
        candidates.push([-similarity, identity_tokens.size, identity]);
      }
    }
  }
  // sorted(set(candidates)): drop duplicate tuples, then sort.
  const unique = new Map();
  for (const candidate of candidates) {
    const key = JSON.stringify(candidate);
    if (!unique.has(key)) unique.set(key, candidate);
  }
  return pySorted([...unique.values()]).slice(0, limit).map(([, , identity]) => identity);
}

// Return non-empty public identities from ordinary and alias fields.
export function _row_identities(row, fields) {
  const identities = [];
  for (const field of fields) {
    const values = field === 'Aliases' ? pySplit(_get(row, field, ''), '|') : [_get(row, field, '')];
    for (const value of values) {
      if (pyStrip(value)) identities.push(pyStrip(value));
    }
  }
  return identities;
}

const _PRODUCT_LABEL_PAREN_RE = pyRe(String.raw`\([^)]*\)`);

// Load the product-domain keyword list from products.csv at import time so
// it stays in sync with the data instead of needing manual updates to a
// hardcoded list. Falls back to a small built-in seed if the file is
// missing (e.g. package built without data/).
// Return high-signal product labels/aliases, never every corpus keyword.
export function _load_product_keywords() {
  const seed = ['saas', 'ecommerce', 'fintech', 'healthcare', 'gaming', 'portfolio',
    'crypto', 'fitness', 'marketplace', 'banking', 'cybersecurity',
    'education', 'travel', 'restaurant', 'real estate', 'social media',
    'beauty', 'spa', 'salon', 'wellness', 'booking'];
  const filepath = pyPath(DATA_DIR, CSV_CONFIG.product.file);
  if (!existsSync(filepath)) {
    return seed;
  }
  let rows;
  try {
    rows = _load_csv(filepath);
  } catch (error) {
    if (!_isReadError(error)) throw error;
    return seed;
  }

  // Python sorts a set here: equal-length labels come out in hash order, which
  // varies per run but never reaches output (see detect_domain and the rewrites).
  const keywords = new Set(seed);
  for (const row of rows) {
    const label = pyLower(pyStrip(_PRODUCT_LABEL_PAREN_RE.sub('', _get(row, 'Product Type', ''))));
    if (pyLen(label) >= 4) {
      keywords.add(label);
    }
  }
  return pySorted(keywords, pyLen, true);
}

export let _DOMAIN_KEYWORDS = null;
export let _DOMAIN_KEYWORDS_SIGNATURE = null;

export function _domain_keywords() {
  const product_path = pyPath(DATA_DIR, CSV_CONFIG.product.file);
  const signature = existsSync(product_path) ? _file_signature(product_path) : null;
  if (_DOMAIN_KEYWORDS !== null && _DOMAIN_KEYWORDS_SIGNATURE === signature) {
    return _DOMAIN_KEYWORDS;
  }

  _DOMAIN_KEYWORDS = {
    color: ['color', 'palette', 'hex', 'rgb', 'token', 'semantic', 'accent', 'destructive', 'muted', 'foreground'],
    chart: ['time series', 'chart', 'graph', 'visualization', 'trend', 'bar chart', 'pie', 'scatter', 'heatmap', 'funnel', 'forecast'],
    landing: ['landing', 'page', 'cta', 'conversion', 'hero', 'testimonial', 'pricing', 'section'],
    product: _load_product_keywords(),
    style: ['style', 'design', 'ui', 'minimalism', 'glassmorphism', 'neumorphism', 'brutalism', 'dark mode', 'flat', 'aurora', 'css', 'implementation', 'variable', 'checklist', 'tailwind'],
    ux: ['ux', 'usability', 'accessibility', 'wcag', 'touch', 'scroll', 'animation', 'keyboard', 'navigation', 'mobile'],
    typography: ['font pairing', 'typography pairing', 'heading font', 'body font'],
    'google-fonts': ['google font', 'font family', 'font weight', 'font style', 'variable font', 'noto', 'font for', 'find font', 'font subset', 'font language', 'monospace font', 'serif font', 'sans serif font', 'display font', 'handwriting font', 'font', 'typography', 'serif', 'sans'],
    icons: ['icon', 'icons', 'lucide', 'phosphor', 'heroicons', 'symbol', 'glyph', 'pictogram', 'svg icon'],
    gsap: ['gsap', 'quickto', 'scrolltrigger', 'stagger', 'magnetic cursor', 'parallax', 'page transition', 'scroll reveal', 'scroll-triggered', 'scrollytelling', 'flip plugin', 'splittext', 'shimmer', 'skeleton loader'],
    react: ['react', 'next.js', 'nextjs', 'suspense', 'memo', 'usecallback', 'useeffect', 'rerender', 'bundle', 'waterfall', 'barrel', 'dynamic import', 'rsc', 'server component'],
    web: ['aria', 'focus', 'outline', 'semantic', 'virtualize', 'autocomplete', 'form', 'input type', 'preconnect', 'drag reorder', 'single pointer', 'touch target', 'native accessibility'],
  };
  _DOMAIN_KEYWORDS_SIGNATURE = signature;
  return _DOMAIN_KEYWORDS;
}

const _ANY_WORD_RE = pyRe(String.raw`\w`);

export function _contains_phrase(text, phrase) {
  if (_ANY_WORD_RE.search(phrase)) {
    // Fast path (same result): the case-sensitive literal pattern can only match where the phrase
    // occurs as a substring, so skip compiling a RegExp for phrases that are absent.
    if (!text.includes(phrase)) return false;
    return Boolean(pyRe(String.raw`(?<!\w)` + pyReEscape(phrase) + String.raw`(?!\w)`).search(text));
  }
  return text.includes(phrase);
}

// Sorted unique strings, like sorted(set(items)).
const _sortedUnique = (items) => pySorted(new Set(items));

// Apply only explicit, semantic rewrites for routing-only vocabulary.
// Returns [query, rewrites].
export function _rewrite_query_for_domain(query, domain, index) {
  if (!domain || !Object.hasOwn(_domain_keywords(), domain)) {
    return [query, []];
  }
  const normalized = _normalize(pyLower(query));
  const vocabulary = new Set(index.vocabulary());
  const rewrites = [];
  const replacement_terms = [];
  for (const keyword of _domain_keywords()[domain]) {
    if (!_contains_phrase(normalized, keyword)) {
      continue;
    }
    if (index.tokenize(keyword).some((token) => vocabulary.has(token))) {
      continue;
    }
    const domainRewrites = _get(_DOMAIN_QUERY_REWRITES, domain, {});
    const replacement = _get(domainRewrites, keyword, null);
    if (replacement) {
      rewrites.push(`${keyword}->${replacement}`);
      replacement_terms.push(replacement);
    }
  }
  if (replacement_terms.length === 0) {
    return [query, []];
  }
  return [`${query} ${_sortedUnique(replacement_terms).join(' ')}`, _sortedUnique(rewrites)];
}

// Domains checked in this fixed order when scores tie, so results are
// deterministic instead of depending on dict/hash ordering.
export const _DOMAIN_TIEBREAK_ORDER = [
  'ux', 'product', 'style', 'color', 'typography', 'google-fonts',
  'chart', 'landing', 'icons', 'gsap', 'react', 'web',
];
export const _DOMAIN_TIEBREAK_RANK = Object.fromEntries(
  _DOMAIN_TIEBREAK_ORDER.map((domain, rank) => [domain, rank]),
);

const _HEX_IN_QUERY_RE = pyRe(String.raw`(?<!\w)#[0-9a-f]{3,8}(?!\w)`, 'i');

// Auto-detect the most relevant domain from query.
//
// Matches are weighted by keyword length (multi-word/longer phrases are
// more specific and score higher than short generic words). Ties are
// broken by a fixed domain priority order, not dict/insertion order.
// With return_scores the result is [domain, runner_up].
export function detect_domain(query, return_scores = false) {
  const query_lower = _normalize(pyLower(query));
  const domain_keywords = _domain_keywords();

  const scores = {};
  for (const [domain, keywords] of Object.entries(domain_keywords)) {
    let total = 0.0;
    for (const kw of keywords) {
      if (_contains_phrase(query_lower, kw)) {
        // weight = 1 point per word in the keyword phrase
        const specificity = Math.max(1, pySplit(kw).length);
        total += domain !== 'product' ? 2.0 * specificity : specificity;
      }
    }
    scores[domain] = total;
  }
  if (_HEX_IN_QUERY_RE.search(query_lower)) {
    scores.color += 2.0;
  }

  const ranked = pySorted(
    Object.entries(scores),
    (item) => [item[1], -_get(_DOMAIN_TIEBREAK_RANK, item[0], 999)],
    true,
  );
  const [best_domain, best_score] = ranked[0];
  const result = best_score > 0 ? best_domain : 'style';

  if (pyTruthy(return_scores)) {
    const runner_up = ranked.length > 1 && ranked[1][1] > 0 ? ranked[1][0] : null;
    return [result, runner_up];
  }
  return result;
}

const _WORDS_RE = pyRe(String.raw`\w+`);

// Resolve an explicit style identity without opening generic variant ranking.
export function _style_identity(rows, query, allow_contained = true) {
  const folded = pyCasefold(pyStrip(pyStr(pyTruthy(query) ? query : '')));
  const query_tokens = new Set(_WORDS_RE.findall(_normalize(folded)));
  const generic_tokens = new Set(['app', 'design', 'interface', 'style', 'system', 'ui']);
  const candidates = [];
  for (const row of rows) {
    const identities = _row_identities(row, _STYLE_IDENTITY_FIELDS);
    if (identities.some((identity) => pyCasefold(identity) === folded)) {
      return row;
    }
    if (!allow_contained) {
      continue;
    }
    for (const identity of identities) {
      const identity_tokens = new Set(_WORDS_RE.findall(_normalize(pyCasefold(identity))));
      if (identity_tokens.size > 0 && [...identity_tokens].every((token) => query_tokens.has(token))
          && [...identity_tokens].some((token) => pyLen(token) >= 4)) {
        const distinctive = [...identity_tokens].filter((token) => !generic_tokens.has(token));
        candidates.push(
          [distinctive.length, identity_tokens.size, pyLen(identity), row]);
      }
    }
  }
  if (candidates.length === 0) {
    return null;
  }
  const sorted = pySorted(candidates, (item) => [item[0], item[1]], true);
  candidates.splice(0, candidates.length, ...sorted);
  const best_score = candidates[0].slice(0, 3);
  const best_rows = new Map();
  for (const candidate of candidates) {
    if (pyCmp(candidate.slice(0, 3), best_score) === 0) {
      best_rows.set(_get(candidate[3], 'Style ID', ''), candidate[3]);
    }
  }
  return best_rows.size === 1 ? best_rows.values().next().value : null;
}

// Return one row whose stable public identity exactly matches the query.
export function _exact_row_identity(rows, query, fields) {
  const folded = pyCasefold(pyStrip(pyStr(pyTruthy(query) ? query : '')));
  const matches = [];
  for (const row of rows) {
    if (_row_identities(row, fields).some((identity) => pyCasefold(identity) === folded)) {
      matches.push(row);
    }
  }
  return matches.length === 1 ? matches[0] : null;
}

// Load rows for optional identity routing, leaving search to report I/O errors.
export function _load_rows_or_empty(filepath) {
  try {
    return _load_csv(filepath);
  } catch (error) {
    if (!_isReadError(error)) throw error;
    return [];
  }
}

export function _project_row(row, columns) {
  const out = {};
  for (const column of columns) if (Object.hasOwn(row, column)) out[column] = _get(row, column, '');
  return out;
}

// Python ints only: booleans and floats (PyFloat) are refused.
export function _valid_max_results(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 20;
}

export function _exact_match_diagnostic(query, reason) {
  return {
    normalized_query: _normalize(query),
    search_query: query,
    query_rewrites: [],
    top_score: pyFloat(0.0),
    runner_up_score: pyFloat(0.0),
    margin: pyFloat(0.0),
    token_coverage: pyFloat(1.0),
    abstained: false,
    calibration_version: _SEARCH_CALIBRATION_VERSION,
    reason,
  };
}

// Resolve a deprecated in-domain alias, or expose a cross-domain redirect.
// Returns [row, redirect].
export function _style_search_destination(rows, matched) {
  if (!pyTruthy(matched) || _get(matched, 'Status', 'active') !== 'deprecated') {
    return [matched, null];
  }
  const parent_id = pyStrip(_get(matched, 'Parent Style ID', ''));
  if (parent_id) {
    const parent = rows.find((row) => _get(row, 'Style ID') === parent_id) ?? null;
    return [parent, null];
  }
  const domain = pyStrip(_get(matched, 'Replacement Domain', ''));
  const replacement_id = pyStrip(_get(matched, 'Replacement ID', ''));
  if (domain === 'style' && replacement_id) {
    const replacement = rows.find((row) => _get(row, 'Style ID') === replacement_id) ?? null;
    return [replacement, null];
  }
  if (domain && replacement_id) {
    return [null, { domain, id: replacement_id }];
  }
  return [null, null];
}

// Validate an rtl request. Returns null when RTL filtering is off.
export function _normalize_rtl_level(rtl, domain) {
  if (rtl === null || rtl === undefined) {
    return null;
  }
  const level = pyCasefold(pyStrip(pyStr(rtl)));
  if (!RTL_LEVEL_CHOICES.includes(level)) {
    throw new PyValueError(
      `unsupported rtl level ${pyRepr(rtl)}; expected one of `
      + `${RTL_LEVEL_CHOICES.join(', ')}`,
    );
  }
  if (!RTL_DOMAINS.has(domain)) {
    throw new PyValueError(
      '--rtl is only supported with --domain style or --domain product; '
      + `got ${pyTruthy(domain) ? pyStr(domain) : 'no explicit domain'}`,
    );
  }
  return level;
}

// Row predicate for a validated rtl level ('all' accepts every level).
export function _rtl_row_filter(level) {
  if (level === 'all') {
    return (row) => RTL_LEVELS.includes(_get(row, 'rtl_level'));
  }
  return (row) => _get(row, 'rtl_level') === level;
}

// Main search function with auto-domain detection.
//
// rtl: null (off) or one of "all", "full", "partial", "caveats". When set,
// only styles/products whose rtl_level matches are ranked and returned; the
// filter runs before max_results truncation, so a narrow level cannot mask
// matching rows. Requires an explicit style/product domain.
// Keyword arguments may also be passed as a trailing plain object, as in Python:
// search(q, 'style', 3, { rtl: 'full' }) or search(q, 'style', { max_results: 3, diagnostics: true }).
export function search(query, domain = null, max_results = MAX_RESULTS, diagnostics = false, rtl = null) {
  if (_isKwargs(max_results)) {
    ({ max_results = MAX_RESULTS, diagnostics = false, rtl = null } = max_results);
  } else if (_isKwargs(diagnostics)) {
    ({ diagnostics = false, rtl = null } = diagnostics);
  }
  if (domain === undefined) domain = null;
  if (!_valid_max_results(max_results)) {
    return { error: 'max_results must be an integer from 1 to 20', domain };
  }
  const rtl_level = _normalize_rtl_level(rtl, domain);
  const auto_detected = domain === null;
  let runner_up = null;
  let style_rows = null;
  let exact_style = null;
  let redirect = null;
  let landing_rows;
  if (domain === null) {
    const style_path = pyPath(DATA_DIR, CSV_CONFIG.style.file);
    style_rows = _load_rows_or_empty(style_path);
    const matched_style = _style_identity(style_rows, query, false);
    if (matched_style !== null) {
      domain = 'style';
      [exact_style, redirect] = _style_search_destination(
        style_rows, matched_style);
    } else {
      [domain, runner_up] = detect_domain(query, true);
    }
  }

  const search_domain = Object.hasOwn(CSV_CONFIG, domain) ? domain : 'style';
  const config = CSV_CONFIG[search_domain];
  const filepath = pyPath(DATA_DIR, config.file);

  if (!existsSync(filepath)) {
    return { error: `File not found: ${filepath}`, domain };
  }

  if (search_domain === 'style' && exact_style === null && redirect === null) {
    if (style_rows === null) {
      style_rows = _load_rows_or_empty(filepath);
    }
    [exact_style, redirect] = _style_search_destination(
      style_rows, _style_identity(style_rows, query));
  } else if (search_domain === 'landing') {
    landing_rows = _load_rows_or_empty(filepath);
    exact_style = _exact_row_identity(
      landing_rows, query, _LANDING_IDENTITY_FIELDS);
  }

  if (rtl_level !== null && exact_style !== null) {
    // An explicit identity lookup still has to respect the RTL filter;
    // otherwise --rtl=full could return a caveats row.
    if (!_rtl_row_filter(rtl_level)(exact_style)) {
      exact_style = null;
    }
  }

  let results;
  let bm25;
  let diagnostic;
  if (exact_style !== null) {
    results = [_project_row(exact_style, config.output_cols)];
    bm25 = null;
    diagnostic = _exact_match_diagnostic(query, 'exact-identity');
  } else if (redirect !== null) {
    [results, bm25] = [[], null];
    diagnostic = {
      normalized_query: _normalize(query),
      search_query: query,
      query_rewrites: [],
      abstained: true,
      calibration_version: _SEARCH_CALIBRATION_VERSION,
      reason: 'cross-domain-redirect',
    };
  } else {
    [results, bm25, diagnostic] = _search_csv_detailed(
      filepath, config.search_cols, config.output_cols, query,
      max_results, _SEARCH_THRESHOLDS[search_domain], search_domain,
      (search_domain === 'style'
        ? (row) => _get(row, 'Status', 'active') === 'active'
        : null),
      // RTL is metadata, not a ranking signal: score the full corpus,
      // then drop non-matching rows before max_results truncation.
      (rtl_level !== null ? _rtl_row_filter(rtl_level) : null),
      search_domain === 'style' ? 'active-only' : '',
    );
  }

  if (search_domain === 'icons' && _contains_phrase(_normalize(pyLower(query)), 'lucide')) {
    results = [];
    Object.assign(diagnostic, { abstained: true, reason: 'unsupported-library' });
  }

  const out = {
    domain,
    query,
    file: config.file,
    count: results.length,
    results,
  };
  if (auto_detected) {
    out.auto_detected = true;
    if (pyTruthy(runner_up)) {
      out.runner_up_domain = runner_up;
    }
  }
  if (redirect !== null) {
    out.redirect = redirect;
  }
  if (pyTruthy(_get(diagnostic, 'error'))) {
    out.error = diagnostic.error;
  }
  if (results.length === 0) {
    if (search_domain === 'landing') {
      out.suggestions = _suggest_identities(
        landing_rows, query, _LANDING_IDENTITY_FIELDS);
    } else {
      out.suggestions = _suggest_terms(
        bm25, query, 6, _SEARCH_THRESHOLDS[search_domain]);
    }
  }
  if (pyTruthy(diagnostics)) {
    out.diagnostics = diagnostic;
  }
  return out;
}

const _MIGRATION_INTENT_RE = pyRe(String.raw`\b(?:migrat\w*|upgrad\w*|replac\w*|instead|modern|current)\b`);
const _LEGACY_WORD_RE = pyRe(String.raw`\b(?:legacy|deprecated)\b`);
const _THREEJS_RELEASE_RE = pyRe(String.raw`\br(\d+)\b`);

// Whether a stack query explicitly targets an older framework generation.
export function _stack_query_requests_legacy(query, stack) {
  const normalized = _normalize(pyCasefold(pyStr(pyTruthy(query) ? query : '')));
  if (LEGACY_ONLY_STACKS.has(stack)) {
    return true;
  }

  const current_version = _get(STACK_CURRENT_VERSIONS, stack, null);
  const stack_name = _get(_STACK_QUERY_NAMES, stack, null);
  if (current_version !== null && stack_name !== null) {
    const matches = pyRe(
      String.raw`\b(?:${stack_name})\s*(?:sdk|ui)?\s*(?:[@(]\s*)?(?:v(?:ersion)?\s*)?`
      + String.raw`(\d+)(?:\.(\d+))?(?!\w)\s*\)?`,
    ).finditer(normalized);
    const requested_versions = [];
    for (const match of matches) {
      requested_versions.push(match.groups().filter((value) => value !== null).map((value) => pyInt(value)));
    }
    if (stack === 'threejs') {
      for (const release of _THREEJS_RELEASE_RE.findall(normalized)) {
        requested_versions.push([0, pyInt(release)]);
      }
    }
    const migration_intent = Boolean(_MIGRATION_INTENT_RE.search(normalized));
    if (requested_versions.length) {
      if (migration_intent && requested_versions.some(
        (requested) => pyCmp(requested, current_version.slice(0, requested.length)) >= 0,
      )) {
        return false;
      }
      return requested_versions.every(
        (requested) => pyCmp(requested, current_version.slice(0, requested.length)) < 0,
      );
    }
  }
  if (_MIGRATION_INTENT_RE.search(normalized)) {
    return false;
  }
  return Boolean(_LEGACY_WORD_RE.search(normalized));
}

const _APPLIES_BASE_RE = pyRe(String.raw`\bbase=([^;]+)`);

// Choose one coherent applicability generation for stack retrieval.
// Returns [row_filter, cache_variant].
export function _stack_row_filter(rows, query, stack) {
  const statuses = new Set(rows.map((row) => _get(row, 'Status', 'unverified')));
  const has_legacy = statuses.has('deprecated');
  const requests_legacy = _stack_query_requests_legacy(query, stack);
  let status_filter;
  let variant;
  if (has_legacy && requests_legacy) {
    status_filter = (row) => _get(row, 'Status') === 'deprecated';
    variant = 'legacy-only';
  } else if (requests_legacy && Object.hasOwn(STACK_CURRENT_VERSIONS, stack)) {
    return [(row) => false, 'legacy-unavailable'];
  } else if (statuses.has('active')) {
    status_filter = (row) => _get(row, 'Status') === 'active';
    variant = 'current-only';
  } else {
    status_filter = (row) => _get(row, 'Status', 'unverified') !== 'deprecated';
    variant = 'non-legacy';
  }

  if (stack !== 'shadcn') {
    return [status_filter, variant];
  }
  const normalized = _normalize(pyCasefold(pyStr(pyTruthy(query) ? query : '')));
  let requested_base;
  if (normalized.includes('base ui')) {
    requested_base = 'base';
  } else if (normalized.includes('react aria')) {
    requested_base = 'aria';
  } else if (normalized.includes('radix') || normalized.includes('aschild')) {
    requested_base = 'radix';
  } else {
    return [status_filter, variant];
  }

  function matches_base(row) {
    const match = _APPLIES_BASE_RE.search(pyCasefold(_get(row, 'Applies To', '')));
    const bases = match ? pySplit(match.group(1), '|') : [];
    return status_filter(row) && bases.includes(requested_base);
  }

  return [matches_base, `${variant};base=${requested_base}`];
}

const _ANY_SPACE_RE = pyRe(String.raw`\s`);

// Resolve a standalone API identifier even when its BM25 IDF is low.
export function _exact_stack_identifier(rows, query, row_filter) {
  const identifier = pyStrip(pyStr(pyTruthy(query) ? query : ''));
  if (pyLen(identifier) < 6 || _ANY_SPACE_RE.search(identifier)) {
    return null;
  }
  const pattern = pyRe(`(?<![A-Za-z0-9_])${pyReEscape(identifier)}(?![A-Za-z0-9_])`, 'i');
  const fields = ['Guideline', 'Description', 'Do', "Don't", 'Code Good', 'Code Bad'];
  const matches = rows.filter((row) => row_filter(row) && fields.some(
    (field) => pattern.search(_get(row, field, '')),
  ));
  return matches.length === 1 ? matches[0] : null;
}

const _NEW_APP_RE = pyRe(String.raw`\b(?:brand new|new)\s+(?:app|application|project)\b`);
const _SUCCESSOR_RE = pyRe(String.raw`\b(?:prefer|choose|use)\b.*\bnew (?:apps?|projects?)\b`);

// Prefer the explicit successor row for a brand-new app on legacy-only stacks.
export function _legacy_successor_guidance(rows, query, stack, row_filter) {
  const normalized = _normalize(pyCasefold(pyStr(pyTruthy(query) ? query : '')));
  if (!LEGACY_ONLY_STACKS.has(stack) || !_NEW_APP_RE.search(normalized)) {
    return null;
  }
  const matches = rows.filter((row) => row_filter(row) && _SUCCESSOR_RE.search(
    pyCasefold([_get(row, 'Guideline', ''), _get(row, 'Description', ''), _get(row, 'Do', '')].join(' ')),
  ));
  return matches.length === 1 ? matches[0] : null;
}

// Search stack-specific guidelines
export function search_stack(query, stack, max_results = MAX_RESULTS, diagnostics = false) {
  if (_isKwargs(max_results)) {
    ({ max_results = MAX_RESULTS, diagnostics = false } = max_results);
  } else if (_isKwargs(diagnostics)) {
    ({ diagnostics = false } = diagnostics);
  }
  if (!_valid_max_results(max_results)) {
    return { error: 'max_results must be an integer from 1 to 20', stack };
  }
  if (!Object.hasOwn(STACK_CONFIG, stack)) {
    return { error: `Unknown stack: ${pyStr(stack)}. Available: ${AVAILABLE_STACKS.join(', ')}` };
  }

  const filepath = pyPath(DATA_DIR, STACK_CONFIG[stack].file);

  if (!existsSync(filepath)) {
    return { error: `Stack file not found: ${filepath}`, stack };
  }

  const rows = _load_rows_or_empty(filepath);
  const [row_filter, cache_variant] = _stack_row_filter(rows, query, stack);
  const threshold = cache_variant === 'legacy-only' ? _NO_THRESHOLD : _STACK_THRESHOLD;
  const successor = _legacy_successor_guidance(rows, query, stack, row_filter);
  const exact = pyTruthy(successor) ? successor : _exact_stack_identifier(rows, query, row_filter);
  let results;
  let bm25;
  let diagnostic;
  if (exact !== null) {
    results = [_project_row(exact, _STACK_COLS.output_cols)];
    bm25 = null;
    diagnostic = _exact_match_diagnostic(query, 'exact-identifier');
  } else {
    [results, bm25, diagnostic] = _search_csv_detailed(
      filepath, _STACK_COLS.search_cols, _STACK_COLS.output_cols, query,
      max_results, threshold, null, row_filter, null,
      cache_variant);
  }

  const out = {
    domain: 'stack',
    stack,
    query,
    file: STACK_CONFIG[stack].file,
    count: results.length,
    results,
  };
  if (pyTruthy(_get(diagnostic, 'error'))) {
    out.error = diagnostic.error;
  }
  if (results.length === 0) {
    out.suggestions = _suggest_terms(
      bm25, query, 6, threshold);
  }
  if (pyTruthy(diagnostics)) {
    out.diagnostics = diagnostic;
  }
  return out;
}
