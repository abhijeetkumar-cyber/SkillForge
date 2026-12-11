#!/usr/bin/env node
// Build docs/SkillForge-Project-Documentation.pdf: every document in docs/, the project
// history and prompt log, the full client source code and CLAUDE.md, in one PDF.
//
// Usage (from the project folder, full stack/skillforge):
//   node docs/tools/build-pdf.mjs
//
// Requirements: Node 18+, Google Chrome or Chromium (set CHROME=/path/to/chrome to override).
// The two build-only packages (marked, puppeteer-core) live in a cache folder outside the
// project (PDF_DEPS_DIR), so client/package.json and client/node_modules do not change.
// Render the diagrams first: doc-tools.sh diagram render (doc-superpowers).

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DOC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.resolve(DOC_DIR, '..');
const CLIENT = path.join(ROOT, 'client');
const OUT = path.join(DOC_DIR, 'SkillForge-Project-Documentation.pdf');
const PKGS = ['marked@15.0.12', 'puppeteer-core@24.10.0'];

// Documents in reading order, grouped into parts. Paths are relative to the project folder.
const PARTS = [
  ['Part I: The Project', [
    'docs/architecture/system-overview.md',
    'docs/guides/getting-started.md',
    'docs/codebase-guide.md',
    'docs/conventions.md',
    'docs/guides/app-walkthrough.md',
  ]],
  ['Part II: Architecture', [
    'docs/architecture/app-shell.md',
    'docs/architecture/design-system.md',
    'docs/architecture/ui-kit.md',
  ]],
  ['Part III: Workflows', [
    'docs/workflows/page-navigation.md',
    'docs/workflows/authentication.md',
    'docs/workflows/learning-resources.md',
    'docs/workflows/profile-and-training-progress.md',
    'docs/workflows/roles-and-assignments.md',
    'docs/workflows/course-ladder.md',
    'docs/workflows/trainee-learning.md',
    'docs/workflows/course-management.md',
    'docs/workflows/management-workspace.md',
    'docs/workflows/forest-homepage.md',
    'docs/workflows/development-and-build.md',
  ]],
  ['Part IV: Process, Prompts and Tools', [
    'docs/project-history.md',
    'docs/plans/2026-12-06-phase-1-frontend-plan.md',
    'docs/plans/2026-12-09-platform-redesign-plan.md',
    'docs/plans/2026-12-10-phase-2-backend-plan.md',
    'docs/workflows/agentic/README.md',
    'docs/workflows/agentic/doc-superpowers.md',
    'docs/workflows/agentic/documentation-specialist.md',
  ]],
  ['Part V: Decisions and Specifications', [
    'docs/adr/README.md',
    'docs/adr/ADR-001-frontend-first-with-api-shaped-mock-services.md',
    'docs/adr/ADR-002-tailwind-4-theme-tokens-and-utilities.md',
    'docs/adr/ADR-003-react-router-data-router-with-layout-routes.md',
    'docs/adr/ADR-004-tanstack-query-for-server-state.md',
    'docs/adr/ADR-005-react-hook-form-and-zod-for-forms.md',
    'docs/adr/ADR-006-phase-1-supporting-libraries.md',
    'docs/adr/ADR-007-company-training-platform-scope.md',
    'docs/adr/ADR-008-learning-resources-links-first-storage-later.md',
    'docs/adr/ADR-009-profiles-and-training-progress-data-first.md',
    'docs/specs/README.md',
  ]],
];
// The appendices of project-history.md move to the end of the PDF; CLAUDE.md follows them.
const HISTORY = 'docs/project-history.md';
const APPENDIX_MARK = '\n## Appendix A:';
const CLAUDE_MD = 'CLAUDE.md';
const ALL_DOCS = [...PARTS.flatMap(([, docs]) => docs), CLAUDE_MD];

// Source files left out of Appendix B.
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '.vite']);
const SKIP_FILES = new Set(['package-lock.json', '.DS_Store']);

function chromePath() {
  const candidates = [
    process.env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error('Chrome not found. Set CHROME=/path/to/chrome.');
  return found;
}

function loadDeps() {
  const dirs = [
    process.env.PDF_DEPS_DIR,
    path.join(homedir(), '.cache', 'skillforge-pdf-deps'),
    path.join(homedir(), '.cache', 'learninghub-pdf-deps'),
  ].filter(Boolean);
  const has = (d) => existsSync(path.join(d, 'node_modules', 'puppeteer-core', 'package.json'));
  let deps = dirs.find(has);
  if (!deps) {
    deps = dirs[0];
    mkdirSync(deps, { recursive: true });
    console.log(`Installing ${PKGS.join(', ')} into ${deps}`);
    execFileSync('npm', ['install', '--prefix', deps, '--no-audit', '--no-fund', '--ignore-scripts', ...PKGS], {
      stdio: 'inherit',
      env: { ...process.env, PUPPETEER_SKIP_DOWNLOAD: '1' },
    });
  }
  const req = createRequire(path.join(deps, 'package.json'));
  return { marked: req('marked'), puppeteer: req('puppeteer-core') };
}

/** Anchor prefix for a document: its path without "docs/" and ".md", for example "adr-README". */
const docKey = (rel) => rel.replace(/^docs\//, '').replace(/\.md$/, '').replace(/[^A-Za-z0-9]+/g, '-');
/** Anchor of one source file in Appendix B. */
const srcKey = (rel) => `src--${rel.replace(/[^A-Za-z0-9]+/g, '-')}`;

/** GitHub-style heading slug. */
function slugify(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const toPosix = (p) => p.split(path.sep).join('/');

function listSource(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      if (!SKIP_DIRS.has(name)) out.push(...listSource(full));
    } else if (!SKIP_FILES.has(name)) {
      out.push(full);
    }
  }
  return out;
}

// Root files first (package.json, index.html, configs), then src/ in folder order.
const SOURCE = listSource(CLIENT)
  .map((f) => toPosix(path.relative(ROOT, f)))
  .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
const SOURCE_SET = new Set(SOURCE);

function sourceAppendix() {
  const totalLines = SOURCE.reduce((n, rel) => n + readFileSync(path.join(ROOT, rel), 'utf8').split('\n').length, 0);
  const rows = SOURCE.map((rel) => {
    const lines = readFileSync(path.join(ROOT, rel), 'utf8').trimEnd().split('\n').length;
    return `<tr><td><a href="#${srcKey(rel)}"><code>${escapeHtml(rel)}</code></a></td><td>${lines}</td></tr>`;
  }).join('\n');
  const files = SOURCE.map((rel) => {
    const text = readFileSync(path.join(ROOT, rel), 'utf8').trimEnd();
    const numbered = text
      .split('\n')
      .map((line, i) => `<span class="ln">${String(i + 1).padStart(3, ' ')}</span>${escapeHtml(line)}`)
      .join('\n');
    return `<h3 id="${srcKey(rel)}" class="src-title"><code>${escapeHtml(rel)}</code></h3>\n<pre class="src"><code>${numbered}</code></pre>`;
  }).join('\n');
  return `<p>${SOURCE.length} files, about ${totalLines} lines.</p>
<table class="src-index"><thead><tr><th>File</th><th>Lines</th></tr></thead><tbody>${rows}</tbody></table>
${files}`;
}

function build() {
  const { marked, puppeteer } = loadDeps();
  const toc = [];
  const sections = [];
  const appendices = [];

  function render(rel, md, { tocDepth2 = true, startSeen, promote = false } = {}) {
    const file = path.join(ROOT, rel);
    const key = docKey(rel);
    const baseDir = path.dirname(file);
    const seen = startSeen ?? new Map();

    const renderer = new marked.Renderer();
    renderer.heading = function ({ tokens, depth, text }) {
      const plain = text.replace(/`/g, '');
      let slug = slugify(plain);
      const n = seen.get(slug) ?? 0;
      seen.set(slug, n + 1);
      if (n) slug = `${slug}-${n}`;
      const id = `${key}--${slug}`;
      const html = this.parser.parseInline(tokens);
      if (depth === 1) toc.push({ id: key, title: html, level: 1 });
      if (depth === 2 && tocDepth2) toc.push({ id, title: html, level: 2 });
      // promote: an appendix H2 becomes an H1, so it gets its own PDF bookmark.
      const tag = promote && depth === 2 ? 1 : depth;
      return `<h${tag} id="${depth === 1 ? key : id}">${html}</h${tag}>\n`;
    };
    renderer.link = function ({ href, title, tokens }) {
      const inner = this.parser.parseInline(tokens);
      let target = href;
      if (href.startsWith('#')) {
        target = `#${key}--${href.slice(1)}`;
      } else if (!/^[a-z]+:/i.test(href)) {
        const [p, frag] = href.split('#');
        const relTarget = toPosix(path.relative(ROOT, path.resolve(baseDir, p)));
        if (ALL_DOCS.includes(relTarget)) {
          const k = docKey(relTarget);
          target = frag ? `#${k}--${frag}` : `#${k}`;
        } else if (SOURCE_SET.has(relTarget)) {
          target = `#${srcKey(relTarget)}`;
        } else {
          // Not in the PDF (a folder, a template, the PDF itself): show the path instead of a dead link.
          return /<code>/.test(inner) ? inner : `${inner} (<code>${escapeHtml(relTarget)}</code>)`;
        }
      }
      return `<a href="${escapeHtml(target)}"${title ? ` title="${escapeHtml(title)}"` : ''}>${inner}</a>`;
    };
    renderer.image = function ({ href, text }) {
      const src = /^[a-z]+:/i.test(href) ? href : pathToFileURL(path.resolve(baseDir, href)).href;
      return `<figure><img src="${escapeHtml(src)}" alt="${escapeHtml(text)}"><figcaption>${escapeHtml(text)}</figcaption></figure>`;
    };
    // A paragraph that holds only a figure must not wrap it in <p> (a <p> cannot hold a <figure>).
    renderer.paragraph = function ({ tokens }) {
      const html = this.parser.parseInline(tokens);
      return html.startsWith('<figure') ? `${html}\n` : `<p>${html}</p>\n`;
    };
    return { html: marked.parse(md, { renderer, gfm: true }), seen };
  }

  const read = (rel) =>
    readFileSync(path.join(ROOT, rel), 'utf8')
      .replace(/^<!-- Generated by doc-superpowers[^>]*-->\n?/, '')
      // The Mermaid source stays in the Markdown. The PDF shows the rendered PNG only.
      .replace(/<details>\s*<summary>Mermaid source<\/summary>[\s\S]*?<\/details>\n?/g, '')
      .replace(/<!-- Auto-generated rows\. Do not edit manually\. -->\n?/g, '');

  for (const [part, docs] of PARTS) {
    toc.push({ part });
    for (const rel of docs) {
      let md = read(rel);
      const isAdr = /^docs\/adr\/ADR-/.test(rel);
      if (rel === HISTORY) {
        const at = md.indexOf(APPENDIX_MARK);
        const main = md.slice(0, at);
        const appendix = md.slice(at);
        const { html, seen } = render(rel, main);
        sections.push(`<section class="chapter" id="${docKey(rel)}">${html}</section>`);
        appendices.push({ rel, md: appendix, seen });
        continue;
      }
      const { html } = render(rel, md, { tocDepth2: !isAdr });
      sections.push(`<section class="chapter${isAdr ? ' adr' : ''}" id="${docKey(rel)}">${html}</section>`);
    }
  }

  // Appendices A and B (from project-history.md), with the source code after the B heading.
  toc.push({ part: 'Appendices' });
  for (const { rel, md, seen } of appendices) {
    const parts = md.split('\n## Appendix B:');
    const a = render(rel, parts[0], { startSeen: seen, promote: true });
    sections.push(`<section class="chapter">${a.html}</section>`);
    const b = render(rel, `## Appendix B:${parts[1]}`, { startSeen: a.seen, promote: true });
    sections.push(`<section class="chapter">${b.html}${sourceAppendix()}</section>`);
  }
  // Appendix C: CLAUDE.md. Its H1 becomes an appendix title.
  const claude = read(CLAUDE_MD).replace(/^# .*$/m, '# Appendix C: CLAUDE.md (Project Quick Reference)');
  sections.push(`<section class="chapter" id="${docKey(CLAUDE_MD)}">${render(CLAUDE_MD, claude, { tocDepth2: false }).html}</section>`);

  // Appendix headings are H2 inside project-history; list them at level 1 under "Appendices".
  const tocHtml = toc
    .map((t) => {
      if (t.part) return `<li class="part">${escapeHtml(t.part)}</li>`;
      const level = /^Appendix [AB]:/.test(t.title) ? 1 : t.level;
      return `<li class="l${level}"><a href="#${t.id}">${t.title}</a></li>`;
    })
    .join('\n');

  const today = new Date().toISOString().slice(0, 10);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>SkillForge: Project Documentation</title>
<style>
  @page { size: A4; margin: 20mm 16mm 20mm 16mm; }
  html { font-family: Inter, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; font-size: 10pt; color: #1e293b; }
  body { margin: 0; line-height: 1.5; }
  h1, h2, h3, h4 { color: #0f172a; break-after: avoid; }
  h1 { font-size: 21pt; border-bottom: 3px solid #4f46e5; padding-bottom: 6px; margin: 0 0 14px; }
  h2 { font-size: 14pt; margin: 22px 0 8px; border-bottom: 1px solid #e0e7ff; padding-bottom: 3px; }
  h3 { font-size: 11.5pt; margin: 16px 0 6px; }
  h4 { font-size: 10.5pt; margin: 12px 0 4px; }
  p, li { orphans: 3; widows: 3; }
  a { color: #4338ca; text-decoration: none; }
  code { font-family: SFMono-Regular, Menlo, Consolas, monospace; font-size: 8.6pt; background: #eef2ff; padding: 0 3px; border-radius: 3px; }
  pre { background: #1e1b4b; color: #e0e7ff; padding: 10px 12px; border-radius: 6px; font-size: 8.2pt; line-height: 1.42; white-space: pre-wrap; word-break: break-word; }
  pre code { background: none; color: inherit; padding: 0; font-size: inherit; }
  pre.src { background: #f8fafc; color: #0f172a; border: 1px solid #e2e8f0; font-size: 7.6pt; }
  pre.src .ln { color: #94a3b8; user-select: none; margin-right: 10px; }
  h3.src-title { margin-top: 18px; }
  h3.src-title code { font-size: 9.5pt; background: none; padding: 0; color: #3730a3; }
  table { border-collapse: collapse; width: 100%; margin: 8px 0 12px; font-size: 8.8pt; }
  th, td { border: 1px solid #e2e8f0; padding: 4px 6px; text-align: left; vertical-align: top; }
  th { background: #eef2ff; color: #0f172a; }
  tr { break-inside: avoid; }
  thead { display: table-header-group; }
  figure { margin: 10px 0 14px; text-align: center; break-inside: avoid; }
  figure img { max-width: 100%; max-height: 225mm; object-fit: contain; border: 1px solid #e2e8f0; border-radius: 4px; }
  /* App walkthrough screenshots: smaller, so a page holds a figure and its text. */
  figure img[src*="/guides/images/"] { max-height: 115mm; }
  figure img[src*="/guides/diagrams/"] { max-height: 90mm; }
  /* Phone screenshots sit side by side, three in a row. */
  figure:has(img[src*="/guides/images/mobile"]) { display: inline-block; width: 30%; margin: 8px 1%; vertical-align: top; }
  figcaption { font-size: 8.5pt; color: #64748b; margin-top: 4px; font-style: italic; }
  blockquote { border-left: 3px solid #4f46e5; margin: 8px 0; padding: 2px 12px; color: #334155; background: #f5f7ff; }
  .chapter { break-before: page; }
  .cover { height: 245mm; display: flex; flex-direction: column; justify-content: center; padding: 0 8mm; }
  .cover .eyebrow { color: #4f46e5; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; font-size: 10pt; }
  .cover h1 { font-size: 36pt; border: 0; margin: 8px 0 6px; }
  .cover h1 span { color: #4f46e5; }
  .cover .sub { font-size: 14pt; color: #334155; margin-bottom: 26px; }
  .cover table { width: auto; font-size: 10pt; }
  .cover td { border: 0; padding: 3px 18px 3px 0; }
  .toc { break-before: page; }
  .toc ol { list-style: none; padding: 0; margin: 0; }
  .toc li.part { margin-top: 14px; font-size: 8.5pt; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: #4f46e5; }
  .toc li.l1 { font-weight: 700; margin-top: 6px; font-size: 10.5pt; }
  .toc li.l2 { margin-left: 18px; font-size: 9.2pt; }
  .toc li a { color: #1e293b; }
</style></head><body>
<section class="cover">
  <div class="eyebrow">Project documentation</div>
  <h1>Skill<span>Forge</span></h1>
  <div class="sub">Training platform for every role in a company. Phase 1 React frontend: architecture, process, prompts, decisions and source code</div>
  <table>
    <tr><td><b>Package</b></td><td>skillforge-client 0.1.0</td></tr>
    <tr><td><b>Stack</b></td><td>React 19 · Vite 8 · Tailwind CSS 4 · React Router 8 · lucide-react</td></tr>
    <tr><td><b>Progress</b></td><td>Steps 0 to 3 and 3b done (dependencies, project shell, UI kit, login and invite, learning resources with the login session). Step 4 (mock data layer) next. First named EduNova</td></tr>
    <tr><td><b>Contents</b></td><td>${ALL_DOCS.length - 2} documents, the project history and prompt log, CLAUDE.md and ${SOURCE.length} source files</td></tr>
    <tr><td><b>Tools</b></td><td>Claude Code · doc-superpowers 3.21.0 · documentation-specialist 3.3.1</td></tr>
    <tr><td><b>Generated</b></td><td>${today}</td></tr>
  </table>
</section>
<section class="toc"><h1 id="toc">Contents</h1><ol>${tocHtml}</ol></section>
${sections.join('\n')}
</body></html>`;

  // Every internal link must point to an id in the document.
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const broken = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]).filter((id) => !ids.has(id));
  const linkCount = [...html.matchAll(/href="#/g)].length;
  if (broken.length) {
    console.error(`Broken internal links (${broken.length}):\n  ${[...new Set(broken)].join('\n  ')}`);
    process.exitCode = 1;
  }
  console.log(`Internal links checked: ${linkCount}, broken: ${broken.length}`);

  const htmlPath = path.join(tmpdir(), 'skillforge-project-documentation.html');
  writeFileSync(htmlPath, html);
  return { puppeteer, htmlPath };
}

const { puppeteer, htmlPath } = build();
const browser = await puppeteer.launch({ executablePath: chromePath(), headless: true, args: ['--allow-file-access-from-files'] });
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load' });
  await page.pdf({
    path: OUT,
    format: 'A4',
    printBackground: true,
    displayHeaderFooter: true,
    margin: { top: '20mm', bottom: '18mm', left: '16mm', right: '16mm' },
    headerTemplate: '<div style="font-size:7.5pt;color:#94a3b8;width:100%;padding:0 16mm;text-align:right;">SkillForge · Project Documentation</div>',
    footerTemplate: '<div style="font-size:7.5pt;color:#94a3b8;width:100%;text-align:center;">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
    outline: true,
    tagged: true,
  });
  const pages = (readFileSync(OUT, 'latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  console.log(`Wrote ${path.relative(ROOT, OUT)} (${pages} pages)`);
} finally {
  await browser.close();
}
