#!/usr/bin/env node
/*
UI/UX Pro Max Search - BM25 search engine for UI/UX style guides
Usage: node search.mjs "<query>" [--domain <domain>] [--stack <stack>] [--max-results 3]
       node search.mjs "<query>" --design-system [-p "Project Name"]
       node search.mjs "<query>" --design-system --tokens dtcg|css
       node search.mjs "<query>" --design-system --persist [-p "Project Name"] --output-dir "<project-root>" [--page "dashboard"]
       node search.mjs "<query>" --design-system --persist --preview [-p "Project Name"] --output-dir "<project-root>"
       node search.mjs "<query>" --design-system --variance 8 --motion 9 --density 7

Domains: style, color, chart, landing, product, ux, typography, google-fonts, icons, gsap, react, web
Stacks: react, nextjs, vue, svelte, astro, swiftui, react-native, flutter, nuxtjs, nuxt-ui,
        html-tailwind, shadcn, jetpack-compose, threejs, angular, laravel

Design dials (1-10, only with --design-system):
  --variance   DESIGN_VARIANCE: 1=centered/minimal, 10=bold/asymmetric
  --motion     MOTION_INTENSITY: 1=subtle, 10=complex; attaches a GSAP snippet from motion.csv
  --density    VISUAL_DENSITY: 1=spacious, 10=dense/dashboard; overrides the spacing scale

Token export (only with --design-system):
  --tokens dtcg  Print W3C Design Tokens JSON (color, font, semantic layers)
  --tokens css   Print :root CSS variables using the same names generate-tokens.cjs emits

Persistence (Master + Overrides pattern):
  --persist      Save design system to design-system/<project-slug>/MASTER.md
  --output-dir   Directory the design-system/ folder is created under (defaults to cwd --
                 always pass this explicitly, pointed at the project root)
  --page         Also create a page-specific override file in design-system/<project-slug>/pages/
                 Token files are master-level only; --page does not emit page-specific tokens
  --force        Overwrite an existing MASTER.md (without this, persistence is skipped
                 if MASTER.md already exists, so prior design decisions aren't lost)
                 With --tokens, also writes tokens.json (and tokens.css when --tokens css)
  --preview      Write preview.html for the generated system (requires --design-system).
                 With --persist, the file is written next to MASTER.md. Without --persist,
                 it is written to --output-dir or to a temp file whose path is printed.
  --lang         Set the preview language tag (e.g. ar, he, zh-Hant); a zh-Hant/zh-Hans tag also selects CJK fonts
  --direction    Set the preview text direction (ltr or rtl)
*/

// Sibling modules are imported relative to this file, so `node <path>/search.mjs` works from any folder.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  CSV_CONFIG, AVAILABLE_STACKS, MAX_RESULTS, RTL_LEVEL_CHOICES, UNTRUNCATED_COLS, search, search_stack,
} from './core.mjs';
import { generate_design_system } from './design-system.mjs';
import { ArgumentParser } from './py-argparse.mjs';
import {
  PyValueError, printOpts, pyJsonDumps, pyLen, pyPrint, pySlice, pyStr, pyTruthy, runMain,
} from './py-compat.mjs';

// The Python version re-wrapped stdout/stderr as UTF-8 on Windows; Node always writes UTF-8.

export const TRUNCATE_AT = 300;

// Python's `x in container` for the column sets core exports (a Set, an array or an object).
const contains = (container, key) => {
  if (container instanceof Set || container instanceof Map) return container.has(key);
  if (Array.isArray(container)) return container.includes(key);
  return Object.prototype.hasOwnProperty.call(container, key);
};

// Format results for Claude consumption (token-optimized)
export function format_output(result, full = false) {
  if ('error' in result) {
    return `Error: ${pyStr(result.error)}`;
  }

  const output = [];
  if (pyTruthy(result.stack)) {
    output.push('## UI Pro Max Stack Guidelines');
    output.push(`**Stack:** ${pyStr(result.stack)} | **Query:** ${pyStr(result.query)}`);
  } else {
    output.push('## UI Pro Max Search Results');
    let domain_note = result.domain;
    if (pyTruthy(result.auto_detected)) {
      domain_note += ' (auto-detected';
      if (pyTruthy(result.runner_up_domain)) {
        domain_note += `, runner-up: ${pyStr(result.runner_up_domain)}`;
      }
      domain_note += ')';
    }
    output.push(`**Domain:** ${pyStr(domain_note)} | **Query:** ${pyStr(result.query)}`);
  }
  output.push(`**Source:** ${pyStr(result.file)} | **Found:** ${pyStr(result.count)} results\n`);

  if (result.count === 0) {
    const redirect = result.redirect;
    if (pyTruthy(redirect)) {
      output.push(
        'This legacy style label is now modeled in the '
        + `\`${pyStr(redirect.domain)}\` domain as \`${pyStr(redirect.id)}\`. `
        + 'Search that domain instead of treating a page composition as a visual style.',
      );
      return output.join('\n');
    }
    output.push(
      'No matches. This is not a match with an empty value -- the query '
      + 'did not hit the database. Retry with broader/different keywords '
      + 'before falling back to general defaults, and say explicitly that '
      + 'no database match was found if you do fall back.',
    );
    const suggestions = pyTruthy(result.suggestions) ? result.suggestions : [];
    if (pyTruthy(suggestions)) {
      output.push(`**Closest known terms:** ${suggestions.join(', ')}`);
    }
    return output.join('\n');
  }

  result.results.forEach((row, index) => {
    const i = index + 1;
    output.push(`### Result ${i}`);
    for (const [key, value] of Object.entries(row)) {
      let value_str = pyStr(value);
      if (!full && !contains(UNTRUNCATED_COLS, key) && pyLen(value_str) > TRUNCATE_AT) {
        value_str = pySlice(value_str, 0, TRUNCATE_AT) + '...';
      }
      output.push(`- **${key}:** ${value_str}`);
    }
    output.push('');
  });

  return output.join('\n');
}

// Reject flags that only apply to --design-system mode.
function _require_design_system(parser, args) {
  if (args.preview) {
    parser.error('--preview requires --design-system');
  }
  if (args.lang !== null || args.direction !== null || args.ui_direction !== null) {
    parser.error('--lang, --direction, and --ui-direction require --design-system');
  }
  if (pyTruthy(args.tokens)) {
    parser.error('--tokens requires --design-system');
  }

  const design_system_only = [
    ['--variance', args.variance !== null],
    ['--motion', args.motion !== null],
    ['--density', args.density !== null],
    ['--project-name', args.project_name !== null],
    ['--format', args.format !== null],
    ['--persist', args.persist],
    ['--page', args.page !== null],
    ['--output-dir', args.output_dir !== null],
    ['--force', args.force],
  ].filter(([, present]) => present).map(([flag]) => flag);
  if (design_system_only.length) {
    const verb = design_system_only.length === 1 ? 'requires' : 'require';
    parser.error(`${design_system_only.join(', ')} ${verb} --design-system`);
  }
}

// Reject incompatible option combinations instead of silently ignoring flags.
export function validate_args(parser, args) {
  if (pyTruthy(args.domain) && pyTruthy(args.stack)) {
    parser.error('--domain cannot be combined with --stack; run separate --domain and --stack queries');
  }
  if (args.design_system && pyTruthy(args.domain)) {
    parser.error('--domain cannot be combined with --design-system; run a separate --domain query');
  }
  if (!args.design_system) {
    _require_design_system(parser, args);
  }
}

// Python's range(a, b) as a list, for choices.
const range = (start, stop) => Array.from({ length: stop - start }, (_, i) => start + i);

// The command-line entry point (Python: if __name__ == "__main__").
function main() {
  const parser = new ArgumentParser({ description: 'UI Pro Max Search' });
  parser.add_argument('query', { help: 'Search query' });
  parser.add_argument('--domain', '-d', { choices: Object.keys(CSV_CONFIG), help: 'Search domain' });
  parser.add_argument('--rtl', {
    nargs: '?',
    const: 'all',
    choices: [...RTL_LEVEL_CHOICES],
    metavar: 'LEVEL',
    help: 'Filter style/product results by RTL compatibility: full (mirrors without work), '
      + 'partial (mirrors with per-component work), caveats (layout depends on reading '
      + 'direction); omit the value for all levels. Requires --domain style or product',
  });
  parser.add_argument('--stack', '-s', { choices: [...AVAILABLE_STACKS], help: `Stack-specific search. Available: ${AVAILABLE_STACKS.join(', ')}` });
  parser.add_argument('--max-results', '-n', {
    type: 'int', choices: range(1, 21), default: MAX_RESULTS, metavar: '1-20', help: 'Max results (default: 3)',
  });
  parser.add_argument('--json', { action: 'store_true', help: 'Output as JSON' });
  parser.add_argument('--full', { action: 'store_true', help: 'Do not truncate long field values in text output' });
  // Design system generation
  parser.add_argument('--design-system', '-ds', { action: 'store_true', help: 'Generate complete design system recommendation' });
  parser.add_argument('--project-name', '-p', { default: null, help: 'Project name for design system output (only with --design-system)' });
  parser.add_argument('--format', '-f', { choices: ['ascii', 'markdown'], default: null, help: 'Output format for design system (default: ascii, only with --design-system, ignored if --json)' });
  // Persistence (Master + Overrides pattern)
  parser.add_argument('--persist', { action: 'store_true', help: 'Save design system to design-system/<project-slug>/MASTER.md (creates hierarchical structure)' });
  parser.add_argument('--page', { default: null, help: 'Create page-specific override file in design-system/<project-slug>/pages/' });
  parser.add_argument('--output-dir', '-o', { default: null, help: 'Output directory for persisted files (default: current directory -- pass this explicitly, pointed at the project root)' });
  parser.add_argument('--force', { action: 'store_true', help: 'Overwrite an existing MASTER.md when persisting (default: skip if it already exists)' });
  parser.add_argument('--preview', { action: 'store_true', help: 'Write a self-contained preview.html of the generated design system (requires --design-system)' });
  parser.add_argument('--lang', { help: 'Set the preview language tag, e.g. ar, he, zh-Hant or zh-Hans; a Chinese script tag also selects the matching CJK font pairing (requires --design-system)' });
  parser.add_argument('--direction', { choices: ['ltr', 'rtl'], help: 'Set the preview text direction (requires --design-system)' });
  parser.add_argument('--ui-direction', {
    choices: ['ltr', 'rtl'],
    help: 'Set the preview UI chrome direction independently from mixed-script titles (requires --design-system)',
  });
  parser.add_argument('--tokens', {
    choices: ['dtcg', 'css'],
    default: null,
    help: 'Export design tokens as W3C DTCG JSON or CSS variables (requires --design-system)',
  });
  // Design dials (1-10), only applied with --design-system
  parser.add_argument('--variance', { type: 'int', choices: range(1, 11), metavar: '1-10', help: 'DESIGN_VARIANCE dial: 1=centered/minimal, 10=bold/asymmetric (only with --design-system)' });
  parser.add_argument('--motion', { type: 'int', choices: range(1, 11), metavar: '1-10', help: 'MOTION_INTENSITY dial: 1=subtle, 10=complex; pulls a matching GSAP snippet from motion.csv (only with --design-system)' });
  parser.add_argument('--density', { type: 'int', choices: range(1, 11), metavar: '1-10', help: 'VISUAL_DENSITY dial: 1=spacious, 10=dense/dashboard; overrides the spacing scale (only with --design-system)' });

  const args = parser.parse_args();
  validate_args(parser, args);

  // Design system takes priority
  if (args.design_system) {
    if (args.rtl !== null) {
      parser.error(
        '--rtl is not supported with --design-system; '
        + 'run a separate --domain style or --domain product query',
      );
    }
    if (pyTruthy(args.stack)) {
      pyPrint(
        `note: --stack ${args.stack} is ignored in --design-system mode; `
        + 'run a separate --stack query for stack-specific guidelines',
        printOpts({ file: 'stderr' }),
      );
    }
    const result = generate_design_system(
      args.query,
      args.project_name,
      pyTruthy(args.format) ? args.format : 'ascii',
      args.persist,
      args.page,
      args.output_dir,
      args.variance,
      args.motion,
      args.density,
      args.force,
      args.preview,
      args.tokens,
      args.lang,
      args.direction,
      args.ui_direction,
    );

    if (args.json) {
      const payload = {
        design_system: result.design_system,
        persistence: result.persistence,
      };
      if (args.preview) {
        payload.preview = result.preview;
      }
      if (result.tokens !== null && result.tokens !== undefined) {
        payload.tokens = result.tokens;
      }
      pyPrint(pyJsonDumps(payload, { indent: 2, ensureAscii: false }));
    } else {
      // Token export is meant to be redirected; keep a trailing newline
      // matching generate-tokens.cjs stdout without doubling print()'s.
      const { text } = result;
      if (pyTruthy(args.tokens)) {
        pyPrint(text.endsWith('\n') ? text : text + '\n', printOpts({ end: '' }));
      } else {
        pyPrint(text);
      }

      if (args.persist) {
        const persistence = pyTruthy(result.persistence) ? result.persistence : {};
        const persist_stream = printOpts({ file: pyTruthy(args.tokens) ? 'stderr' : 'stdout' });
        pyPrint('\n' + '='.repeat(60), persist_stream);
        if (persistence.status === 'skipped_exists') {
          pyPrint(`⚠️  ${pyStr(persistence.message ?? 'MASTER.md already exists; not overwritten.')}`, persist_stream);
        } else {
          const ds_dir = persistence.design_system_dir ?? 'design-system/<project>';
          pyPrint(`✅ Design system persisted to ${pyStr(ds_dir)}/`, persist_stream);
          for (const f of persistence.created_files ?? []) {
            pyPrint(`   📄 ${pyStr(f)}`, persist_stream);
          }
          pyPrint('', persist_stream);
          pyPrint(`📖 Usage: When building a page, check ${pyStr(ds_dir)}/pages/[page].md first.`, persist_stream);
          pyPrint('   If it exists, its rules override MASTER.md. Otherwise, use MASTER.md.', persist_stream);
        }
        pyPrint('='.repeat(60), persist_stream);
      }

      if (args.preview) {
        const preview = pyTruthy(result.preview) ? result.preview : {};
        const preview_stream = printOpts({ file: pyTruthy(args.tokens) ? 'stderr' : 'stdout' });
        pyPrint('\n' + '='.repeat(60), preview_stream);
        if (preview.status === 'skipped_exists') {
          pyPrint(`⚠️  ${pyStr(preview.message ?? 'preview.html already exists; not overwritten.')}`, preview_stream);
        } else {
          pyPrint(`✅ Design system preview: ${pyStr(preview.preview_file ?? null)}`, preview_stream);
        }
        pyPrint('='.repeat(60), preview_stream);
      }
    }
  // Stack search
  } else if (pyTruthy(args.stack)) {
    if (args.rtl !== null) {
      parser.error(
        '--rtl cannot be combined with --stack; '
        + 'use --domain style or --domain product',
      );
    }
    const result = search_stack(args.query, args.stack, args.max_results);
    if (args.json) {
      pyPrint(pyJsonDumps(result, { indent: 2, ensureAscii: false }));
    } else {
      pyPrint(format_output(result, args.full));
    }
  // Domain search
  } else {
    let result;
    try {
      result = search(args.query, args.domain, args.max_results, { rtl: args.rtl });
    } catch (exc) {
      if (exc instanceof PyValueError) parser.error(exc.message);
      throw exc;
    }
    if (args.json) {
      pyPrint(pyJsonDumps(result, { indent: 2, ensureAscii: false }));
    } else {
      pyPrint(format_output(result, args.full));
    }
  }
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
