#!/usr/bin/env node
// Build the guide PDFs from Markdown in docs/guides/: a cover, a contents page, then the sections.
//   walkthrough: docs/guides/app-walkthrough.md -> docs/SkillForge-App-Walkthrough.pdf (30 pages)
//   summary:     docs/guides/project-summary.md -> docs/SkillForge-Project-Summary.pdf (about 20 pages)
//   script:      docs/guides/presentation-script.md -> docs/SkillForge-Presentation-Script.pdf
//   code:        docs/guides/code-explained.md -> docs/SkillForge-Code-Explained.pdf
//
// Usage (from the project folder, full stack/skillforge):
//   node docs/tools/build-guide-pdf.mjs              (all guides)
//   node docs/tools/build-guide-pdf.mjs summary      (one guide: walkthrough, summary, script or code)
//
// It uses the same build-only packages as build-pdf.mjs (marked, puppeteer-core) from the
// cache folder outside the project, and Google Chrome. Render the walkthrough diagrams first:
//   doc-tools.sh diagram render docs/guides/app-walkthrough.md   (doc-superpowers)
// Screenshots are in docs/guides/images/. The summary reuses diagrams of the other documents.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DOC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// One entry for each guide.
//   newPagePerSection: each "## " section starts on a new page (except the ids in "joined").
//   newPageBefore: with flowing sections, the ids of the sections that still start a new page.
//   tocFiles: the contents page also lists the "### " headings, smaller, under their section.
//   css: extra CSS for this guide only.
const GUIDES = {
  walkthrough: {
    source: 'guides/app-walkthrough.md',
    out: 'SkillForge-App-Walkthrough.pdf',
    header: 'SkillForge · App Walkthrough',
    coverTitle: (title) => title.replace('SkillForge App Walkthrough: ', 'App Walkthrough: '),
    sub: 'A page-by-page guide to the Phase 1 React app: what each page shows, which routes lead to it, and how the app works.',
    newPagePerSection: true,
    joined: ['18-the-folder-structure', '20-what-comes-next'],
  },
  summary: {
    source: 'guides/project-summary.md',
    out: 'SkillForge-Project-Summary.pdf',
    header: 'SkillForge · Project Summary',
    coverTitle: () => 'Project Summary',
    sub: 'The short version of the SkillForge project documentation (about 260 pages): the product, the architecture, each feature, the decisions and the next steps.',
    newPagePerSection: false,
    newPageBefore: [],
  },
  script: {
    source: 'guides/presentation-script.md',
    out: 'SkillForge-Presentation-Script.pdf',
    header: 'SkillForge · Presentation Script',
    coverTitle: () => 'Presentation Script',
    sub: 'What to show and what to say in a 12 to 15 minute presentation of the project, with a live demo and likely questions.',
    newPagePerSection: false,
    newPageBefore: ['questions-you-may-get'],
  },
  code: {
    source: 'guides/code-explained.md',
    out: 'SkillForge-Code-Explained.pdf',
    header: 'SkillForge · Code Explained',
    coverTitle: () => 'Code Explained',
    sub: 'Every file of the Phase 1 React app, block by block and in the order it was built: why each part came when it did, which page connects to which page, and what happens in each workflow.',
    newPagePerSection: true,
    joined: ['2-the-build-order-and-why', '4-how-the-app-starts'],
    tocFiles: true,
    css: 'h3 { break-after: avoid; border-top: 1px solid #e2e8f0; padding-top: 8px; } h2 + h3 { border-top: 0; } h3 code { font-size: 10.5pt; } .toc ol ol { font-size: 8.5pt; line-height: 1.5; padding-left: 18px; margin: 0 0 6px; column-count: 2; }',
  },
};

function findChrome() {
  const candidates = [
    process.env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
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
  const deps = dirs.find((d) => existsSync(path.join(d, 'node_modules', 'puppeteer-core', 'package.json')));
  if (!deps) throw new Error('Run node docs/tools/build-pdf.mjs once first: it installs marked and puppeteer-core.');
  const req = createRequire(path.join(deps, 'package.json'));
  return { marked: req('marked'), puppeteer: req('puppeteer-core') };
}

const slugify = (text) =>
  text.toLowerCase().trim().replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function build(name, { marked, puppeteer }) {
  const guide = GUIDES[name];
  const SOURCE = path.join(DOC_DIR, guide.source);
  const OUT = path.join(DOC_DIR, guide.out);
  const joinedIds = new Set(guide.joined ?? []);
  const newPageIds = new Set(guide.newPageBefore ?? []);
  const md = readFileSync(SOURCE, 'utf8')
    .replace(/<!--[\s\S]*?-->\n?/g, '')
    // The Mermaid source is for editing; the PDF shows the rendered PNG above it.
    .replace(/<details>\s*<summary>Mermaid source<\/summary>[\s\S]*?<\/details>\n?/g, '');

  const [, title] = md.match(/^# (.+)$/m);
  const body = md.replace(/^# .+\n/m, '');
  const toc = [];

  const renderer = new marked.Renderer();
  renderer.heading = function ({ tokens, depth, text }) {
    const id = slugify(text.replace(/`/g, ''));
    if (depth === 2) toc.push({ id, text: text.replace(/`/g, ''), files: [] });
    if (depth === 3 && guide.tocFiles && toc.length) toc.at(-1).files.push({ id, text: text.replace(/`/g, '') });
    let cls = '';
    if (depth === 2 && guide.newPagePerSection && joinedIds.has(id)) cls = ' class="joined"';
    if (depth === 2 && !guide.newPagePerSection && newPageIds.has(id)) cls = ' class="new-page"';
    return `<h${depth} id="${id}"${cls}>${this.parser.parseInline(tokens)}</h${depth}>\n`;
  };
  // Each image becomes a figure with its alt text as the caption. Paths become file URLs.
  renderer.image = ({ href, text }) => {
    const file = path.resolve(path.dirname(SOURCE), href);
    const kind = href.includes('diagrams/') ? 'diagram' : href.includes('mobile') ? 'phone' : 'screen';
    return `<figure class="${kind}"><img src="${pathToFileURL(file).href}" alt="${escapeHtml(text)}"><figcaption>${escapeHtml(text)}</figcaption></figure>`;
  };
  // A paragraph that holds only a figure must not wrap it in <p>.
  renderer.paragraph = function ({ tokens }) {
    const html = this.parser.parseInline(tokens);
    return html.startsWith('<figure') ? `${html}\n` : `<p>${html}</p>\n`;
  };

  const content = marked.parse(body, { renderer, gfm: true });
  const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const link = (item) => `<a href="#${item.id}">${escapeHtml(item.text)}</a>`;
  const tocHtml = toc
    .map((item) => `<li>${link(item)}${item.files.length ? `<ol>${item.files.map((f) => `<li>${link(f)}</li>`).join('')}</ol>` : ''}</li>`)
    .join('\n');

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
  @page { size: A4; margin: 18mm 16mm 18mm 16mm; }
  body { font-family: -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; color: #0f172a; font-size: 10pt; line-height: 1.5; margin: 0; }
  h2 { break-before: ${guide.newPagePerSection ? 'page' : 'auto'}; break-after: avoid; font-size: 17pt; color: #312e81; border-bottom: 3px solid #4f46e5; padding-bottom: 5px; margin: 0 0 12px; }
  h3 { font-size: 12pt; margin: 16px 0 6px; color: #1e1b4b; }
  ${guide.newPagePerSection ? '' : 'h2 { margin-top: 26px; } h3 { break-after: avoid; } .toc { break-after: page; } h2.new-page { break-before: page; margin-top: 0; } hr { display: none; } body figure.diagram img { max-height: 118mm; }'}
  p, li { margin: 4px 0; }
  ul, ol { padding-left: 20px; }
  a { color: #4338ca; text-decoration: none; }
  code { font-family: "SF Mono", Menlo, Consolas, monospace; font-size: 8.6pt; background: #eef2ff; padding: 1px 4px; border-radius: 3px; }
  pre { background: #0f172a; color: #e2e8f0; padding: 10px 12px; border-radius: 6px; font-size: 8.2pt; line-height: 1.4; white-space: pre-wrap; break-inside: avoid; }
  pre code { background: none; padding: 0; color: inherit; font-size: inherit; }
  table { border-collapse: collapse; width: 100%; margin: 8px 0 12px; font-size: 8.5pt; break-inside: auto; }
  tr { break-inside: avoid; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; vertical-align: top; }
  th { background: #eef2ff; }
  figure { margin: 10px 0 14px; text-align: center; break-inside: avoid; }
  figure img { max-width: 100%; border: 1px solid #e2e8f0; border-radius: 6px; }
  figure.screen img { max-height: 112mm; }
  /* Phone screenshots sit side by side, three in a row. */
  figure.phone { display: inline-block; width: 30%; margin: 8px 1%; vertical-align: top; }
  figure.phone img { max-height: 110mm; }
  figure.diagram img { max-height: 76mm; border: 0; }
  figcaption { font-size: 8.5pt; color: #64748b; margin-top: 4px; font-style: italic; }
  .cover { height: 250mm; display: flex; flex-direction: column; justify-content: center; }
  .cover .brand { display: inline-block; background: #4f46e5; color: #fff; font-weight: 700; padding: 6px 14px; border-radius: 8px; width: fit-content; }
  .cover h1 { font-size: 30pt; line-height: 1.15; margin: 18px 0 10px; color: #1e1b4b; }
  .cover .sub { font-size: 13pt; color: #334155; }
  .cover .meta { margin-top: 30px; font-size: 10pt; color: #64748b; }
  /* Short closing sections share a page with the section before them. */
  h2.joined { break-before: auto; margin-top: 26px; }
  .toc { break-before: page; }
  .toc h2 { break-before: avoid; }
  .toc ol { font-size: 11pt; line-height: 2; padding-left: 0; list-style: none; }
  ${guide.css ?? ''}
  </style></head><body>
  <section class="cover">
    <span class="brand">SkillForge</span>
    <h1>${escapeHtml(guide.coverTitle(title))}</h1>
    <p class="sub">${escapeHtml(guide.sub)}</p>
    <p class="meta">Built ${date} from docs/${guide.source}</p>
  </section>
  <section class="toc"><h2 id="contents">Contents</h2><ol>${tocHtml}</ol></section>
  ${content}
  </body></html>`;

  const htmlFile = path.join(tmpdir(), `skillforge-${name}.html`);
  writeFileSync(htmlFile, html);
  const browser = await puppeteer.launch({ executablePath: findChrome(), headless: true, args: ['--allow-file-access-from-files'] });
  const page = await browser.newPage();
  await page.goto(pathToFileURL(htmlFile).href, { waitUntil: 'networkidle0' });
  await page.pdf({
    path: OUT,
    format: 'A4',
    printBackground: true,
    displayHeaderFooter: true,
    margin: { top: '18mm', bottom: '18mm', left: '16mm', right: '16mm' },
    headerTemplate: `<div style="font-size:7.5pt;color:#94a3b8;width:100%;padding:0 16mm;text-align:right;">${guide.header}</div>`,
    footerTemplate: '<div style="font-size:7.5pt;color:#94a3b8;width:100%;text-align:center;">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
  });
  await browser.close();
  const pages = (readFileSync(OUT, 'latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  console.log(`Wrote ${path.relative(path.dirname(DOC_DIR), OUT)} (${pages} pages)`);
}

const requested = process.argv[2];
if (requested && !GUIDES[requested]) {
  console.error(`Unknown guide "${requested}". Use one of: ${Object.keys(GUIDES).join(', ')}`);
  process.exit(2);
}
const deps = loadDeps();
for (const name of requested ? [requested] : Object.keys(GUIDES)) {
  await build(name, deps).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
