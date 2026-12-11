// Python 3.9 argparse and textwrap behaviour for the ui-ux-pro-max command-line scripts.
// Covers what the scripts use: one positional, store, store_true, nargs="?", type=int, choices,
// metavar, abbreviations, usage errors (exit code 2) and -h/--help output with the same wrapping.

import { basename } from 'node:path';
import {
  PySystemExit, PyValueError, pyInt, pyLen, pyRe, pyRepr, pySlice, pyStr, pyStrip,
} from './py-compat.mjs';

// argparse.SUPPRESS is not needed by the scripts; OPTIONAL is nargs="?".
const OPTIONAL = '?';

// ============ TEXTWRAP ============

// textwrap's whitespace set and the chunk regex of TextWrapper (break_on_hyphens=True).
const TEXTWRAP_WHITESPACE = '\t\n\x0b\x0c\r ';
const WORD_PUNCT = '[\\w!"\\\'&.,?]';
const LETTER = '[^\\d\\W]';
const WS_CLASS = '[\\t\\n\\x0b\\x0c\\r\\ ]';
const NWS_CLASS = '[^\\t\\n\\x0b\\x0c\\r\\ ]';
const WORDSEP_RE = pyRe(`
        ( # any whitespace
          ${WS_CLASS}+
        | # em-dash between words
          (?<=${WORD_PUNCT}) -{2,} (?=\\w)
        | # word, possibly hyphenated
          ${NWS_CLASS}+? (?:
            # hyphenated word
              -(?: (?<=${LETTER}{2}-) | (?<=${LETTER}-${LETTER}-))
              (?= ${LETTER} -? ${LETTER})
            | # end of word
              (?=${WS_CLASS}|\\Z)
            | # em-dash
              (?<=${WORD_PUNCT}) (?=-{2,}\\w)
            )
        )`, 'x');

// textwrap.wrap(text, width, initial_indent, subsequent_indent) with the other options at their defaults.
export function textwrapWrap(text, width, initialIndent = '', subsequentIndent = '') {
  // _munge_whitespace: expand tabs (tabsize 8), then every whitespace character becomes a space.
  let munged = expandTabs(text, 8);
  munged = Array.from(munged, (ch) => (TEXTWRAP_WHITESPACE.includes(ch) ? ' ' : ch)).join('');
  // _split: the chunk regex keeps its group, so split() returns words and spaces; empty chunks drop out.
  const chunks = WORDSEP_RE.split(munged).filter((chunk) => chunk);
  return wrapChunks(chunks, width, initialIndent, subsequentIndent);
}

// str.expandtabs(tabsize).
function expandTabs(text, tabsize) {
  let out = '';
  let column = 0;
  for (const ch of text) {
    if (ch === '\t') {
      const spaces = tabsize - (column % tabsize);
      out += ' '.repeat(spaces);
      column += spaces;
    } else {
      out += ch;
      column = ch === '\n' || ch === '\r' ? 0 : column + 1;
    }
  }
  return out;
}

// TextWrapper._wrap_chunks with drop_whitespace=True and break_long_words=True.
function wrapChunks(chunkList, totalWidth, initialIndent, subsequentIndent) {
  const lines = [];
  if (totalWidth <= 0) throw new PyValueError(`invalid width ${totalWidth} (must be > 0)`);
  const chunks = [...chunkList].reverse();
  while (chunks.length) {
    let curLine = [];
    let curLen = 0;
    const indent = lines.length ? subsequentIndent : initialIndent;
    const width = totalWidth - pyLen(indent);
    if (pyStrip(chunks[chunks.length - 1]) === '' && lines.length) chunks.pop();
    while (chunks.length) {
      const l = pyLen(chunks[chunks.length - 1]);
      if (curLen + l <= width) {
        curLine.push(chunks.pop());
        curLen += l;
      } else break;
    }
    if (chunks.length && pyLen(chunks[chunks.length - 1]) > width) {
      // _handle_long_word: cut the word at the space left on this line.
      const spaceLeft = width < 1 ? 1 : width - curLen;
      const last = chunks[chunks.length - 1];
      curLine.push(pySlice(last, 0, spaceLeft));
      chunks[chunks.length - 1] = pySlice(last, spaceLeft);
      curLen = curLine.reduce((sum, chunk) => sum + pyLen(chunk), 0);
    }
    if (curLine.length && pyStrip(curLine[curLine.length - 1]) === '') {
      curLen -= pyLen(curLine[curLine.length - 1]);
      curLine = curLine.slice(0, -1);
    }
    if (curLine.length) lines.push(indent + curLine.join(''));
  }
  return lines;
}

// textwrap.fill().
const textwrapFill = (text, width, initialIndent, subsequentIndent) => textwrapWrap(text, width, initialIndent, subsequentIndent).join('\n');

// ============ TERMINAL WIDTH ============

// shutil.get_terminal_size().columns: $COLUMNS when it is a positive int, else the terminal, else 80.
function terminalColumns() {
  let columns = 0;
  try {
    columns = pyInt(process.env.COLUMNS);
  } catch {
    columns = 0;
  }
  if (columns > 0) return columns;
  if (process.stdout.isTTY && process.stdout.columns) return process.stdout.columns;
  return 80;
}

// ============ ACTIONS ============

// One add_argument() call.
class Action {
  constructor(names, options) {
    this.option_strings = names.filter((name) => name.startsWith('-'));
    this.isPositional = this.option_strings.length === 0;
    this.action = options.action ?? 'store';
    this.dest = options.dest ?? (this.isPositional ? names[0] : destFromOptions(this.option_strings));
    this.nargs = this.action === 'store_true' || this.action === 'help' ? 0 : (options.nargs ?? null);
    this.const = this.action === 'store_true' ? true : (options.const ?? null);
    this.default = this.action === 'store_true' ? (options.default ?? false) : (options.default ?? null);
    this.type = options.type ?? null;
    this.choices = options.choices ?? null;
    this.required = options.required ?? this.isPositional;
    this.help = options.help ?? null;
    this.metavar = options.metavar ?? null;
  }
}

// argparse's dest for an optional: the first long option (or the first option), dashes stripped, "-" -> "_".
function destFromOptions(optionStrings) {
  const long = optionStrings.find((s) => s.length > 1 && s.startsWith('--'));
  const chosen = long ?? optionStrings[0];
  return chosen.replace(/^-+/, '').replace(/-/g, '_');
}

// ArgumentError: "argument --x/-y: message".
class ArgumentError extends Error {
  constructor(action, message) {
    const name = action === null ? null : actionName(action);
    super(name === null ? message : `argument ${name}: ${message}`);
  }
}

// _get_action_name.
function actionName(action) {
  if (action.option_strings.length) return action.option_strings.join('/');
  if (action.metavar !== null) return action.metavar;
  return action.dest;
}

// ============ PARSER ============

export class ArgumentParser {
  constructor({ description = null, prog = null } = {}) {
    this.prog = prog ?? basename(process.argv[1] ?? 'script');
    this.description = description;
    this.actions = [];
    this.optionStringActions = new Map();
    this.add_argument('-h', '--help', { action: 'help', help: 'show this help message and exit' });
  }

  // parser.add_argument(*names, **options).
  add_argument(...args) {
    const options = typeof args[args.length - 1] === 'object' ? args.pop() : {};
    const action = new Action(args, options);
    this.actions.push(action);
    for (const optionString of action.option_strings) this.optionStringActions.set(optionString, action);
    return action;
  }

  // parser.error(message): usage and message on stderr, exit code 2.
  error(message) {
    process.stderr.write(this.format_usage());
    process.stderr.write(`${this.prog}: error: ${message}\n`);
    throw new PySystemExit(2);
  }

  // parser.parse_args(argv): returns an object with one key per dest.
  parse_args(argv = process.argv.slice(2)) {
    const namespace = {};
    for (const action of this.actions) {
      if (action.action !== 'help' && !(action.dest in namespace)) namespace[action.dest] = action.default;
    }
    let extras;
    try {
      extras = this.parseKnownArgs([...argv], namespace);
    } catch (error) {
      if (error instanceof ArgumentError) this.error(error.message);
      throw error;
    }
    if (extras.length) this.error(`unrecognized arguments: ${extras.join(' ')}`);
    return namespace;
  }

  // _parse_optional: classify one argument string.
  parseOptional(argString) {
    if (!argString) return null;
    if (argString[0] !== '-') return null;
    if (this.optionStringActions.has(argString)) return [this.optionStringActions.get(argString), argString, null];
    if (pyLen(argString) === 1) return null;
    if (argString.includes('=')) {
      const at = argString.indexOf('=');
      const optionString = argString.slice(0, at);
      const explicitArg = argString.slice(at + 1);
      if (this.optionStringActions.has(optionString)) return [this.optionStringActions.get(optionString), optionString, explicitArg];
    }
    const optionTuples = this.getOptionTuples(argString);
    if (optionTuples.length > 1) {
      const options = optionTuples.map((tuple) => tuple[1]).join(', ');
      this.error(`ambiguous option: ${argString} could match ${options}`);
    } else if (optionTuples.length === 1) {
      return optionTuples[0];
    }
    if (/^-\d+$|^-\d*\.\d+$/.test(argString)) return null;
    if (argString.includes(' ')) return null;
    return [null, argString, null];
  }

  // _get_option_tuples: abbreviation matching.
  getOptionTuples(optionString) {
    const result = [];
    const chars = Array.from(optionString);
    if (chars[0] === '-' && chars[1] === '-') {
      let prefix = optionString;
      let explicitArg = null;
      if (optionString.includes('=')) {
        const at = optionString.indexOf('=');
        prefix = optionString.slice(0, at);
        explicitArg = optionString.slice(at + 1);
      }
      for (const [candidate, action] of this.optionStringActions) {
        if (candidate.startsWith(prefix)) result.push([action, candidate, explicitArg]);
      }
    } else if (chars[0] === '-' && chars[1] !== '-') {
      const shortPrefix = pySlice(optionString, 0, 2);
      const shortExplicitArg = pySlice(optionString, 2);
      for (const [candidate, action] of this.optionStringActions) {
        if (candidate === shortPrefix) result.push([action, candidate, shortExplicitArg]);
        else if (candidate.startsWith(optionString)) result.push([action, candidate, null]);
      }
    } else {
      this.error(`unexpected option string: ${optionString}`);
    }
    return result;
  }

  // _parse_known_args.
  parseKnownArgs(argStrings, namespace) {
    const optionStringIndices = new Map();
    const patternParts = [];
    let afterDoubleDash = false;
    argStrings.forEach((argString, i) => {
      if (afterDoubleDash) {
        patternParts.push('A');
        return;
      }
      if (argString === '--') {
        patternParts.push('-');
        afterDoubleDash = true;
        return;
      }
      const tuple = this.parseOptional(argString);
      if (tuple === null) patternParts.push('A');
      else {
        optionStringIndices.set(i, tuple);
        patternParts.push('O');
      }
    });
    const argStringsPattern = patternParts.join('');
    const seenActions = new Set();
    const extras = [];
    let positionals = this.actions.filter((action) => action.isPositional);

    const takeAction = (action, argumentStrings, optionString = null) => {
      seenActions.add(action);
      const value = this.getValues(action, argumentStrings);
      if (action.action === 'help') {
        process.stdout.write(this.format_help());
        throw new PySystemExit(0);
      }
      namespace[action.dest] = action.action === 'store_true' ? true : value;
      return optionString;
    };

    const consumeOptional = (startIndex) => {
      let [action, optionString, explicitArg] = optionStringIndices.get(startIndex);
      const actionTuples = [];
      let stop;
      for (;;) {
        if (action === null) {
          extras.push(argStrings[startIndex]);
          return startIndex + 1;
        }
        if (explicitArg !== null) {
          const argCount = this.matchArgument(action, 'A');
          if (argCount === 0 && Array.from(optionString)[1] !== '-') {
            actionTuples.push([action, [], optionString]);
            const char = optionString[0];
            optionString = char + Array.from(explicitArg)[0];
            const newExplicitArg = pySlice(explicitArg, 1) || null;
            if (this.optionStringActions.has(optionString)) {
              action = this.optionStringActions.get(optionString);
              explicitArg = newExplicitArg;
            } else {
              throw new ArgumentError(action, `ignored explicit argument ${pyRepr(explicitArg)}`);
            }
          } else if (argCount === 1) {
            stop = startIndex + 1;
            actionTuples.push([action, [explicitArg], optionString]);
            break;
          } else {
            throw new ArgumentError(action, `ignored explicit argument ${pyRepr(explicitArg)}`);
          }
        } else {
          const start = startIndex + 1;
          const selected = argStringsPattern.slice(start);
          const argCount = this.matchArgument(action, selected);
          stop = start + argCount;
          actionTuples.push([action, argStrings.slice(start, stop), optionString]);
          break;
        }
      }
      for (const [act, args, optString] of actionTuples) takeAction(act, args, optString);
      return stop;
    };

    const consumePositionals = (startIndex) => {
      const selected = argStringsPattern.slice(startIndex);
      const argCounts = this.matchArgumentsPartial(positionals, selected);
      let index = startIndex;
      argCounts.forEach((argCount, i) => {
        const action = positionals[i];
        const args = argStrings.slice(index, index + argCount);
        index += argCount;
        takeAction(action, args);
      });
      positionals = positionals.slice(argCounts.length);
      return index;
    };

    let startIndex = 0;
    const indices = [...optionStringIndices.keys()];
    const maxOptionStringIndex = indices.length ? Math.max(...indices) : -1;
    while (startIndex <= maxOptionStringIndex) {
      const nextOptionStringIndex = Math.min(...indices.filter((index) => index >= startIndex));
      if (startIndex !== nextOptionStringIndex) {
        const positionalsEndIndex = consumePositionals(startIndex);
        if (positionalsEndIndex > startIndex) {
          startIndex = positionalsEndIndex;
          continue;
        } else {
          startIndex = positionalsEndIndex;
        }
      }
      if (!optionStringIndices.has(startIndex)) {
        extras.push(...argStrings.slice(startIndex, nextOptionStringIndex));
        startIndex = nextOptionStringIndex;
      }
      startIndex = consumeOptional(startIndex);
    }
    const stopIndex = consumePositionals(startIndex);
    extras.push(...argStrings.slice(stopIndex));

    const requiredActions = this.actions.filter((action) => !seenActions.has(action) && action.required).map(actionName);
    if (requiredActions.length) this.error(`the following arguments are required: ${requiredActions.join(', ')}`);
    return extras;
  }

  // _get_nargs_pattern.
  nargsPattern(action) {
    let pattern;
    if (action.nargs === null) pattern = '(-*A-*)';
    else if (action.nargs === OPTIONAL) pattern = '(-*A?-*)';
    else if (action.nargs === 0) pattern = '(-*-*)';
    else throw new Error(`nargs ${action.nargs} is not supported`);
    if (!action.isPositional) pattern = pattern.replace(/-\*/g, '').replace(/-/g, '');
    return pattern;
  }

  // _match_argument: how many argument strings the action takes.
  matchArgument(action, pattern) {
    const match = new RegExp(`^${this.nargsPattern(action)}`).exec(pattern);
    if (match === null) {
      const messages = { null: 'expected one argument', '?': 'expected at most one argument' };
      throw new ArgumentError(action, messages[String(action.nargs)] ?? `expected ${action.nargs} argument`);
    }
    return match[1].length;
  }

  // _match_arguments_partial.
  matchArgumentsPartial(actions, pattern) {
    for (let i = actions.length; i > 0; i -= 1) {
      const full = actions.slice(0, i).map((action) => this.nargsPattern(action)).join('');
      const match = new RegExp(`^${full}`).exec(pattern);
      if (match !== null) return match.slice(1).map((group) => group.length);
    }
    return [];
  }

  // _get_values.
  getValues(action, argStrings) {
    const strings = [...argStrings];
    const dashAt = strings.indexOf('--');
    if (dashAt !== -1) strings.splice(dashAt, 1);
    if (!strings.length && action.nargs === OPTIONAL) {
      let value = action.isPositional ? action.default : action.const;
      if (typeof value === 'string') {
        value = this.getValue(action, value);
        this.checkValue(action, value);
      }
      return value;
    }
    if (strings.length === 1 && (action.nargs === null || action.nargs === OPTIONAL)) {
      const value = this.getValue(action, strings[0]);
      this.checkValue(action, value);
      return value;
    }
    const values = strings.map((s) => this.getValue(action, s));
    for (const v of values) this.checkValue(action, v);
    return values;
  }

  // _get_value: apply type=int.
  getValue(action, argString) {
    if (action.type === 'int') {
      try {
        return pyInt(argString);
      } catch (error) {
        if (error instanceof PyValueError) throw new ArgumentError(action, `invalid int value: ${pyRepr(argString)}`);
        throw error;
      }
    }
    return argString;
  }

  // _check_value: choices.
  checkValue(action, value) {
    if (action.choices !== null && !action.choices.includes(value)) {
      const choices = action.choices.map(pyRepr).join(', ');
      throw new ArgumentError(action, `invalid choice: ${pyRepr(value)} (choose from ${choices})`);
    }
  }

  // ============ HELP FORMATTING ============

  // HelpFormatter settings for the current terminal.
  formatterSettings() {
    const width = terminalColumns() - 2;
    return { width, maxHelpPosition: Math.min(24, Math.max(width - 20, 2 * 2)) };
  }

  // _metavar_formatter result for one value.
  metavarFor(action, defaultMetavar) {
    if (action.metavar !== null) return action.metavar;
    if (action.choices !== null) return `{${action.choices.map(pyStr).join(',')}}`;
    return defaultMetavar;
  }

  // _format_args.
  formatArgs(action, defaultMetavar) {
    const metavar = this.metavarFor(action, defaultMetavar);
    if (action.nargs === null) return metavar;
    if (action.nargs === OPTIONAL) return `[${metavar}]`;
    return '';
  }

  // _format_actions_usage (no mutually exclusive groups).
  formatActionsUsage(actions) {
    const parts = [];
    for (const action of actions) {
      if (action.isPositional) {
        parts.push(this.formatArgs(action, action.dest));
      } else {
        const optionString = action.option_strings[0];
        let part = action.nargs === 0
          ? optionString
          : `${optionString} ${this.formatArgs(action, action.dest.toUpperCase())}`;
        if (!action.required) part = `[${part}]`;
        parts.push(part);
      }
    }
    let text = parts.join(' ');
    text = text.replace(/([[(]) /g, '$1');
    text = text.replace(/ ([\])])/g, '$1');
    text = text.replace(/[[(] *[\])]/g, '');
    text = text.replace(/\(([^|]*)\)/g, '$1');
    return pyStrip(text);
  }

  // _format_usage with prefix "usage: ".
  formatUsageText(currentIndent = 0) {
    const { width } = this.formatterSettings();
    const prefix = 'usage: ';
    const optionals = this.actions.filter((action) => !action.isPositional);
    const positionals = this.actions.filter((action) => action.isPositional);
    const { prog } = this;
    const actionUsage = this.formatActionsUsage([...optionals, ...positionals]);
    let usage = [prog, actionUsage].filter((s) => s).join(' ');
    const textWidth = width - currentIndent;
    if (pyLen(prefix) + pyLen(usage) > textWidth) {
      const partRegexp = /\(.*?\)+(?=\s|$)|\[.*?\]+(?=\s|$)|\S+/g;
      const optParts = this.formatActionsUsage(optionals).match(partRegexp) ?? [];
      const posParts = this.formatActionsUsage(positionals).match(partRegexp) ?? [];
      const getLines = (parts, indent, linePrefix = null) => {
        const lines = [];
        let line = [];
        let lineLen = linePrefix !== null ? pyLen(linePrefix) - 1 : pyLen(indent) - 1;
        for (const part of parts) {
          if (lineLen + 1 + pyLen(part) > textWidth && line.length) {
            lines.push(indent + line.join(' '));
            line = [];
            lineLen = pyLen(indent) - 1;
          }
          line.push(part);
          lineLen += pyLen(part) + 1;
        }
        if (line.length) lines.push(indent + line.join(' '));
        if (linePrefix !== null) lines[0] = pySlice(lines[0], pyLen(indent));
        return lines;
      };
      let lines;
      if (pyLen(prefix) + pyLen(prog) <= 0.75 * textWidth) {
        const indent = ' '.repeat(pyLen(prefix) + pyLen(prog) + 1);
        if (optParts.length) {
          lines = getLines([prog, ...optParts], indent, prefix);
          lines.push(...getLines(posParts, indent));
        } else if (posParts.length) {
          lines = getLines([prog, ...posParts], indent, prefix);
        } else {
          lines = [prog];
        }
      } else {
        const indent = ' '.repeat(pyLen(prefix));
        const parts = [...optParts, ...posParts];
        lines = getLines(parts, indent);
        if (lines.length > 1) {
          lines = [];
          lines.push(...getLines(optParts, indent));
          lines.push(...getLines(posParts, indent));
        }
        lines = [prog, ...lines];
      }
      usage = lines.join('\n');
    }
    return `${prefix}${usage}\n\n`;
  }

  // HelpFormatter.format_help() post-processing: collapse blank runs, one trailing newline.
  static finish(text) {
    const collapsed = text.replace(/\n\n\n+/g, '\n\n');
    return `${collapsed.replace(/^\n+|\n+$/g, '')}\n`;
  }

  // parser.format_usage().
  format_usage() {
    return ArgumentParser.finish(this.formatUsageText());
  }

  // _format_action_invocation.
  formatInvocation(action) {
    if (action.isPositional) return this.metavarFor(action, action.dest);
    if (action.nargs === 0) return action.option_strings.join(', ');
    const argsString = this.formatArgs(action, action.dest.toUpperCase());
    return action.option_strings.map((optionString) => `${optionString} ${argsString}`).join(', ');
  }

  // parser.format_help().
  format_help() {
    const { width, maxHelpPosition } = this.formatterSettings();
    let out = this.formatUsageText();
    if (this.description) {
      const textWidth = Math.max(width - 0, 11);
      const text = pyStrip(this.description.replace(/[ \t\n\r\f\v]+/g, ' '));
      out += `${textwrapFill(text, textWidth, '', '')}\n\n`;
    }
    const groups = [
      ['positional arguments', this.actions.filter((action) => action.isPositional)],
      ['optional arguments', this.actions.filter((action) => !action.isPositional)],
    ];
    // _action_max_length is shared by every section and counts the section indent (2).
    let actionMaxLength = 0;
    for (const [, actions] of groups) {
      for (const action of actions) actionMaxLength = Math.max(actionMaxLength, pyLen(this.formatInvocation(action)) + 2);
    }
    for (const [title, actions] of groups) {
      if (!actions.length) continue;
      const currentIndent = 2;
      const helpPosition = Math.min(actionMaxLength + 2, maxHelpPosition);
      const helpWidth = Math.max(width - helpPosition, 11);
      const actionWidth = helpPosition - currentIndent - 2;
      let items = '';
      for (const action of actions) {
        let header = this.formatInvocation(action);
        let indentFirst = 0;
        if (!action.help) {
          header = `${' '.repeat(currentIndent)}${header}\n`;
        } else if (pyLen(header) <= actionWidth) {
          header = `${' '.repeat(currentIndent)}${header}${' '.repeat(actionWidth - pyLen(header))}  `;
          indentFirst = 0;
        } else {
          header = `${' '.repeat(currentIndent)}${header}\n`;
          indentFirst = helpPosition;
        }
        const parts = [header];
        if (action.help) {
          const helpText = pyStrip(action.help.replace(/[ \t\n\r\f\v]+/g, ' '));
          const helpLines = textwrapWrap(helpText, helpWidth);
          parts.push(`${' '.repeat(indentFirst)}${helpLines[0]}\n`);
          for (const line of helpLines.slice(1)) parts.push(`${' '.repeat(helpPosition)}${line}\n`);
        } else if (!header.endsWith('\n')) {
          parts.push('\n');
        }
        items += parts.filter((part) => part).join('');
      }
      out += `\n${title}:\n${items}\n`;
    }
    return ArgumentParser.finish(out);
  }
}
