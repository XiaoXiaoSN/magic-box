import { setRuntimePrefs } from '@functions/runtimePrefs';
import {
  DEFAULT_TIMEZONE_OFFSET,
  isValidTimezoneOffset,
} from '@functions/timezone';

export class TerminalUsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TerminalUsageError';
  }
}

export interface TerminalOptions {
  input: string;
  hasInput: boolean;
  directives: string[];
  only: string[];
  json: boolean;
  raw: boolean;
  list: boolean;
  help: boolean;
  prefsPath?: string;
  timezoneOffset?: number;
  locale?: string;
}

const OPTION_NAME = /^[A-Za-z_][A-Za-z0-9_-]*$/;

export function parseArguments(args: string[]): TerminalOptions {
  const result: TerminalOptions = {
    input: '',
    hasInput: false,
    directives: [],
    only: [],
    json: false,
    raw: false,
    list: false,
    help: false,
  };
  const input: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--') {
      const remaining = args.slice(index + 1);
      input.push(...remaining.filter((value) => !value.startsWith('::')));
      result.directives.push(
        ...remaining
          .filter((value) => value.startsWith('::'))
          .map((value) => value.slice(2)),
      );
      result.hasInput ||= remaining.some((value) => !value.startsWith('::'));
      break;
    }
    if (arg === '--json') result.json = true;
    else if (arg === '--raw') result.raw = true;
    else if (arg === '--list') result.list = true;
    else if (arg === '--help' || arg === '-h') result.help = true;
    else if (arg === '--timezone' || arg === '--locale' || arg === '--prefs') {
      const value = args[++index];
      if (value === undefined || value.trim() === '')
        throw new TerminalUsageError(`${arg} needs a value`);
      if (arg === '--prefs') result.prefsPath = value;
      else if (arg === '--locale') {
        if (!['en', 'tw', 'zh_TW'].includes(value))
          throw new TerminalUsageError('Locale must be en or tw');
        result.locale = value === 'tw' ? 'zh_TW' : value;
      } else {
        const offset = Number(value);
        if (!isValidTimezoneOffset(offset))
          throw new TerminalUsageError(
            'Timezone must be a supported offset between -12 and 14',
          );
        result.timezoneOffset = offset;
      }
    } else if (arg === '--only') {
      const value = args[++index];
      if (value === undefined || value.trim() === '')
        throw new TerminalUsageError('--only needs a source id or name');
      const selectors = value.split(',').map((selector) => selector.trim());
      if (selectors.some((selector) => selector === ''))
        throw new TerminalUsageError('--only contains an empty source name');
      result.only.push(...selectors);
    } else if (arg === '--opt' || arg === '-o') {
      const value = args[++index];
      if (value === undefined || !value.includes('='))
        throw new TerminalUsageError(`${arg} needs key=value`);
      const key = value.slice(0, value.indexOf('='));
      if (!OPTION_NAME.test(key))
        throw new TerminalUsageError(`Invalid option key: ${key}`);
      result.directives.push(value);
    } else if (arg.startsWith('::')) {
      result.directives.push(arg.slice(2));
    } else if (arg.startsWith('--')) {
      throw new TerminalUsageError(`Unknown option: ${arg}`);
    } else {
      input.push(arg);
      result.hasInput = true;
    }
  }
  result.input = input.join(' ');
  if (result.json && result.raw)
    throw new TerminalUsageError('--json and --raw cannot be combined');
  if (result.list && result.raw)
    throw new TerminalUsageError('--list and --raw cannot be combined');
  if (result.list && result.hasInput)
    throw new TerminalUsageError('--list cannot be combined with input');
  if (result.list && result.directives.length > 0)
    throw new TerminalUsageError('--list cannot be combined with --opt');
  return result;
}

export function withTerminalDirectives(
  input: string,
  directives: string[],
): string {
  return [input, ...directives.map((directive) => `::${directive}`)]
    .filter((part) => part.length > 0)
    .join('\n');
}

const isPrefsObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export function applyTerminalPreferences(
  options: TerminalOptions,
  saved: unknown = {},
): void {
  if (!isPrefsObject(saved))
    throw new TerminalUsageError('Preferences must be a JSON object');
  let prefs = saved;
  if (Object.hasOwn(saved, 'version') || Object.hasOwn(saved, 'prefs')) {
    if (saved.version !== 1)
      throw new TerminalUsageError('Unsupported settings backup version');
    if (!isPrefsObject(saved.prefs))
      throw new TerminalUsageError(
        'Settings backup must contain a prefs object',
      );
    prefs = saved.prefs;
  }
  const { timezoneOffset, timezoneMode } = prefs;
  const { locale } = saved;
  if (
    timezoneOffset !== undefined &&
    (typeof timezoneOffset !== 'number' ||
      !isValidTimezoneOffset(timezoneOffset))
  ) {
    throw new TerminalUsageError('Invalid timezoneOffset in preferences');
  }
  if (
    timezoneMode !== undefined &&
    timezoneMode !== 'fixed' &&
    timezoneMode !== 'system'
  )
    throw new TerminalUsageError('Invalid timezoneMode in preferences');
  if (
    locale !== undefined &&
    locale !== 'en' &&
    locale !== 'tw' &&
    locale !== 'zh_TW'
  )
    throw new TerminalUsageError('Invalid locale in preferences');
  setRuntimePrefs({
    timezoneMode:
      options.timezoneOffset !== undefined
        ? 'fixed'
        : (timezoneMode ?? 'fixed'),
    timezoneOffset:
      options.timezoneOffset ?? timezoneOffset ?? DEFAULT_TIMEZONE_OFFSET,
    locale: options.locale ?? (locale === 'tw' ? 'zh_TW' : locale) ?? 'en',
    analytics: false,
  });
}

export const terminalHelp = `Usage: magic-box-tui [OPTIONS] [INPUT ...]
Input comes from arguments, piped stdin, or the interactive prompt. Arguments beginning with :: are option directives and are placed on separate lines.

  --json                 Print machine-readable results or source metadata
  --raw                  Print the first matching plaintext result
  --only SOURCE          Run one source by id or unambiguous name; repeat or comma-separate
  --list                 List available headless sources and their default inputs
  --opt, -o key=value    Add a shared ::option=value directive; repeat as needed
  --timezone HOURS       Set the timezone offset (default: UTC+8)
  --locale en|tw         Set the output locale
  --prefs FILE           Read a web settings backup or mb_prefs JSON
  --                     Treat remaining arguments as input
  -h, --help             Show this help

Interactive controls: type to search, Up/Down to select, Enter or y to copy, Ctrl+Y to copy from the input, Esc to exit.
Only headless, non-network sources are enabled. Empty piped input is a usage error.
`;
