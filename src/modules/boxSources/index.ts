import {
  CSV_SHARED_OPTION_KEYS,
  hasExclusiveCsvOption,
} from '@functions/csv/commands';
import {
  CSV_AUTO_INPUT_LIMIT,
  CSV_EXPLICIT_INPUT_LIMIT,
  detectTableShape,
} from '@functions/csv/detect';
import { parseDateString } from '@functions/helper';
import { JSON_TOOL_OPTION_KEYS } from '@functions/json/commands';
import type { BoxOptions } from '@modules/Box';
import {
  hasTomlDocumentShape,
  hasXmlDocumentShape,
  hasYamlDocumentShape,
} from './dataConverterShape';
import {
  createLazyBoxSource,
  type LazyBoxSource,
  type LazyBoxSourceDefinition,
} from './lazySource';

const optionMatcher =
  (keys: readonly string[]) =>
  (_input: string, options: BoxOptions): boolean =>
    options !== null && keys.some((key) => options[key] !== undefined);

const DATA_CONVERTER_OPTION_KEYS = [
  'json',
  'tojson',
  'yaml',
  'yml',
  'toyaml',
  'toyml',
  'toml',
  'totoml',
  'xml',
  'toxml',
] as const;

const dataConverterOptionMatcher = optionMatcher(DATA_CONVERTER_OPTION_KEYS);
const hashOptionMatcher = optionMatcher([
  'hash',
  'md5',
  'sha1',
  'sha256',
  'sha384',
  'sha512',
]);
const certificateOptionMatcher = optionMatcher(['cert', 'certificate', 'ca']);
const base85OptionMatcher = optionMatcher([
  'base85',
  'base85encode',
  'base85decode',
  'ascii85',
]);
const durationOptionMatcher = optionMatcher([
  'duration',
  'humantime',
  'parseduration',
  'duration2s',
  'humanize',
]);
const timestampOptionMatcher = optionMatcher(['timestamp', 'unix', 'ts']);
const timestampCanHandle = (input: string, options: BoxOptions): boolean => {
  if (timestampOptionMatcher(input, options)) return true;

  const match = /^[+-]?(\d+)$/.exec(input.trim());
  if (!match) return false;
  const digits = match[1].replace(/^0+(?=\d)/, '');
  return digits.length >= 9 && digits.length <= 22;
};

const dataConverterCanHandle = (
  input: string,
  options: BoxOptions,
): boolean => {
  if (dataConverterOptionMatcher(input, options)) return true;

  const trimmed = input.trim();
  if (!trimmed) return false;
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
    hasXmlDocumentShape(trimmed)
  ) {
    return true;
  }

  return hasTomlDocumentShape(trimmed) || hasYamlDocumentShape(trimmed);
};

// a shared `::json` alone does not ask for a table, so it still needs the
// table guess; it only lifts the size cap the way an explicit request does
const csvCanHandle = (input: string, options: BoxOptions): boolean => {
  if (hasExclusiveCsvOption(options)) return true;
  const jsonRequested =
    options !== null &&
    CSV_SHARED_OPTION_KEYS.some((key) => options[key] !== undefined);
  const limit = jsonRequested ? CSV_EXPLICIT_INPUT_LIMIT : CSV_AUTO_INPUT_LIMIT;
  return input.length <= limit && detectTableShape(input) !== null;
};

const certificateCanHandle = (input: string, options: BoxOptions): boolean =>
  certificateOptionMatcher(input, options) ||
  input.includes('-----BEGIN CERTIFICATE-----');

const mathCanHandle = (input: string, options: BoxOptions): boolean => {
  if (optionMatcher(['math'])(input, options)) return true;

  const trimmed = input.trim();
  if (parseDateString(trimmed) !== null) return false;
  if (/^\d+(?:-\d+){2,}$/.test(trimmed)) return false;
  if (/^\d+(?:\/\d+){2,}$/.test(trimmed)) return false;

  const shape = /[+\-*/^%!<>=&|]|[a-zA-Z]+\s*\(|\d+n\b|\d+\s*[a-zA-Z°]|\bto\b/;
  return (
    shape.test(trimmed) && (/\d/.test(trimmed) || /[<>=!&|]/.test(trimmed))
  );
};
const htmlEntityOptionMatcher = optionMatcher(['htmlencode', 'htmldecode']);
const htmlEntityCanHandle = (input: string, options: BoxOptions): boolean =>
  htmlEntityOptionMatcher(input, options) ||
  (input.length <= 100 * 1024 &&
    /&(?:#(?:[xX][\da-fA-F]+|\d+)|[a-zA-Z][a-zA-Z\d]*);/.test(input));
const httpStatusOptionMatcher = optionMatcher(['http']);
const httpStatusCanHandle = (input: string, options: BoxOptions): boolean =>
  httpStatusOptionMatcher(input, options) ||
  (input.length <= 256 &&
    /^(?:http|status)(?:\s+|:\s*)\d{3}$/i.test(input.trim()));

const definitions: readonly LazyBoxSourceDefinition[] = [
  {
    id: 'color',
    name: 'Color',
    description:
      'Convert HEX, RGB, and HSL colors; use ::cmyk, ::lighten, ::darken, or ::colormix for more formats and adjustments.',
    defaultInput: '#ff6347',
    tag: '🎨',
    kind: 'Convert',
    optionKeys: ['cmyk', 'lighten', 'darken', 'colormix', 'mixcolor', 'blend'],
    headless: true,
    load: () => import('./ColorBoxSource').then((module) => module.default),
  },
  {
    id: 'color-contrast',
    name: 'Color Contrast',
    description:
      'WCAG contrast ratio between two hex colors (space- or newline-separated).',
    defaultInput: '#000000 #ffffff\n::contrast',
    tag: '#',
    kind: 'Analyze',
    defaultDisabled: true,
    optionKeys: ['contrast'],
    headless: true,
    canHandle: optionMatcher(['contrast']),
    load: () =>
      import('./ColorContrastBoxSource').then((module) => module.default),
  },
  {
    id: 'escape-string',
    name: 'Escape String',
    description:
      'Unescape JSON-escaped strings (\\") and strip ANSI color codes.',
    defaultInput: '"{\\"message\\":\\"something here\\"}"',
    tag: '\\',
    kind: 'Decode',
    optionKeys: [],
    headless: true,
    load: () =>
      import('./EscapeStringBoxSource').then((module) => module.default),
  },
  {
    id: 'base64-decode',
    name: 'Base64 Decode',
    description: 'Decode a Base64 encoded string back into readable text.',
    defaultInput: 'SGVsbG8gV29ybGQK',
    tag: '◱',
    kind: 'Decode',
    optionKeys: ['language', 'lang', 'l'],
    headless: true,
    workerSafe: true,
    load: () =>
      import('./Base64BoxSource').then(
        (module) => module.Base64DecodeBoxSource,
      ),
  },
  {
    id: 'cron-expression',
    name: 'Cron Expression',
    description: 'Translate cron expressions into human-readable schedules.',
    defaultInput: '*/5 0 12 * * ?',
    tag: '⏱',
    kind: 'Time',
    optionKeys: ['l', 'lang', 'locale'],
    headless: true,
    workerSafe: true,
    load: () =>
      import('./CronExpressionBoxSource').then((module) => module.default),
  },
  {
    id: 'data-converter',
    name: 'Data Converter',
    description: 'Pretty-print and convert between JSON, YAML, TOML and XML.',
    defaultInput:
      '{"name":"John Doe","age":30,"isStudent":false,"courses":[{"name":"History","credits":3},{"name":"Math","credits":4}]}\n\n::toYAML\n::toTOML\n::toXML',
    tag: '{ }',
    kind: 'Format',
    optionKeys: [...DATA_CONVERTER_OPTION_KEYS],
    headless: true,
    workerSafe: true,
    supportsLargeInput: true,
    canHandle: dataConverterCanHandle,
    load: () =>
      import('./DataConverterBoxSource').then((module) => module.default),
  },
  {
    id: 'json-tools',
    name: 'JSON Tools',
    description:
      'Merge, pick/omit, query (RFC 6901 JSON Pointer) and JSONL-convert JSON. ::jsonmerge (objects separated by a --- line), ::jsonpick=a,b, ::jsonomit=a,b, ::jsonpointer=/a/0, ::tojsonl, ::fromjsonl, ::jsonl (auto).',
    defaultInput: '{"a":1,"b":{"x":1}}\n---\n{"b":{"y":2},"c":3}\n::jsonmerge',
    tag: '{}',
    kind: 'Transform',
    defaultDisabled: true,
    optionKeys: JSON_TOOL_OPTION_KEYS,
    headless: true,
    workerSafe: true,
    canHandle: optionMatcher(JSON_TOOL_OPTION_KEYS),
    load: () => import('./JsonToolsBoxSource').then((module) => module.default),
  },
  {
    id: 'csv',
    name: 'CSV Table',
    description:
      'Auto-detects CSV/TSV tables (spreadsheet copies too) and converts them to Markdown and JSON. ::csv, ::tsv, ::md, ::json pick outputs and also turn a JSON array into a table; ::col=email keeps columns; ::sep=;, ::header, ::noheader adjust parsing. ::csvcheck reports records with the wrong number of fields.',
    defaultInput:
      'name,email,city\nAlice,alice@example.com,Taipei\nBob,bob@example.com,"Tokyo, Japan"',
    tag: 'CSV',
    kind: 'Convert',
    // a literal so the docs generator can read it statically; the registry
    // test keeps it equal to CSV_OPTION_KEYS
    optionKeys: [
      'csv',
      'tocsv',
      'tsv',
      'totsv',
      'md',
      'markdown',
      'col',
      'column',
      'sep',
      'delimiter',
      'header',
      'noheader',
      'csvcheck',
      'json',
      'tojson',
    ],
    headless: true,
    workerSafe: true,
    supportsLargeInput: true,
    canHandle: csvCanHandle,
    load: () => import('./CsvBoxSource').then((module) => module.default),
  },
  {
    id: 'date-calculate',
    name: 'Date Calculate',
    description:
      'Add or subtract time, calculate a duration, or compare multiple time zones with ::tzcompare.',
    defaultInput: 'now + 7d',
    tag: '⏱',
    kind: 'Time',
    optionKeys: [
      'relative',
      'timeago',
      'timelater',
      'relativetime',
      'tz',
      'timezone',
      'tzcompare',
    ],
    headless: true,
    workerSafe: true,
    load: () =>
      import('./DateCalculateBoxSource').then((module) => module.default),
  },
  {
    id: 'duration',
    name: 'Duration',
    description:
      'Convert numeric seconds/milliseconds or human duration formats (e.g. 10s, 8789sec, 1m48s, 1h3s) to/from human durations and clock formats.',
    defaultInput: '3661\n::duration',
    tag: '#',
    kind: 'Convert',
    optionKeys: [
      'duration',
      'humantime',
      'parseduration',
      'duration2s',
      'humanize',
    ],
    headless: true,
    canHandle: durationOptionMatcher,
    load: () => import('./DurationBoxSource').then((module) => module.default),
  },
  {
    id: 'generate-qr-code',
    name: 'Generate QR Code',
    description: 'Turn any input into a scannable QR code.',
    defaultInput: 'https://mb.10oz.tw/list\n::qrcode\n',
    tag: '▦',
    kind: 'Transform',
    optionKeys: ['qr', 'qrcode'],
    headless: false,
    canHandle: optionMatcher(['qr', 'qrcode']),
    load: () =>
      import('./GenerateQRCodeBoxSource').then((module) => module.default),
  },
  {
    id: 'hash',
    name: 'Hash',
    description:
      'Compute SHA-256 for plain text, or select another hash with a directive.',
    defaultInput: 'hello world\n::sha256',
    tag: '#',
    kind: 'Hash',
    optionKeys: ['hash', 'md5', 'sha1', 'sha256', 'sha384', 'sha512'],
    headless: true,
    canHandle: (input, options) =>
      hashOptionMatcher(input, options) ||
      (input.length > 0 &&
        input.length <= 100_000 &&
        (!options || Object.keys(options).length === 0)),
    load: () => import('./HashBoxSource').then((module) => module.default),
  },
  {
    id: 'jwt-decode',
    name: 'JWT Decode',
    description:
      'Decode a JWT, render NumericDate claims in the preferred timezone, and optionally verify HS256/HS384/HS512 with ::secret.',
    defaultInput:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c',
    tag: '🔑',
    kind: 'Decode',
    optionKeys: ['secret'],
    headless: true,
    load: () => import('./JWTBoxSource').then((module) => module.default),
  },
  {
    id: 'objectid',
    name: 'ObjectId',
    description:
      'Decode a MongoDB ObjectId timestamp, random value, and counter with ::objectid.',
    defaultInput: '507f1f77bcf86cd799439011\n::objectid',
    tag: '#',
    kind: 'Analyze',
    defaultDisabled: true,
    optionKeys: ['objectid', 'object-id'],
    headless: true,
    canHandle: optionMatcher(['objectid', 'object-id']),
    load: () => import('./ObjectIdBoxSource').then((module) => module.default),
  },
  {
    id: 'ksuid',
    name: 'KSUID',
    description: 'Decode a KSUID timestamp and 128-bit payload with ::ksuid.',
    defaultInput: '0ujtsYcgvSTl8PAuAdqWYSMnLOv\n::ksuid',
    tag: '#',
    kind: 'Analyze',
    defaultDisabled: true,
    optionKeys: ['ksuid'],
    headless: true,
    canHandle: optionMatcher(['ksuid']),
    load: () => import('./KsuidBoxSource').then((module) => module.default),
  },
  {
    id: 'k8s-secret',
    name: 'K8s Secret',
    description: 'Base64-decode all values inside a Kubernetes Secret YAML.',
    defaultInput:
      'apiVersion: v1\nkind: Secret\nmetadata:\n  name: mysecret\ntype: Opaque\ndata:\n  username: dXNlcg==\n  password: cGFzc3dvcmQ=',
    tag: '⎈',
    kind: 'Decode',
    optionKeys: [],
    headless: true,
    load: () => import('./K8sSecretBoxSource').then((module) => module.default),
  },
  {
    id: 'math-expression',
    name: 'Math Expression',
    description: 'Evaluate mathematical expressions with standard operators.',
    defaultInput: '1 + 2 * (3 + 4) / 5',
    tag: '=',
    kind: 'Compute',
    optionKeys: ['math'],
    headless: true,
    workerSafe: true,
    canHandle: mathCanHandle,
    load: () =>
      import('./MathExpressionBoxSource').then((module) => module.default),
  },
  {
    id: 'my-ip',
    name: 'My IP',
    description: 'Show your public IP address along with geolocation.',
    defaultInput: 'ip',
    tag: '◉',
    kind: 'Info',
    optionKeys: [],
    headless: false,
    sideEffects: 'network',
    load: () => import('./MyIPBoxSource').then((module) => module.default),
  },
  {
    id: 'now',
    name: 'Now',
    description:
      'Display the current time in UTC, the preferred timezone, and Unix timestamp.',
    defaultInput: 'now',
    tag: '⏱',
    kind: 'Time',
    optionKeys: [],
    headless: true,
    workerSafe: true,
    load: () => import('./NowBoxSource').then((module) => module.default),
  },
  {
    id: 'password-generator',
    name: 'Password Generator',
    description: 'Generates a secure random password.',
    defaultInput: '::password',
    tag: '🔑',
    kind: 'Generate',
    optionKeys: [
      'password',
      'pwd',
      'pass',
      'len',
      'noupper',
      'nolower',
      'nonumbers',
      'nosymbols',
    ],
    headless: true,
    canHandle: optionMatcher([
      'password',
      'pwd',
      'pass',
      'len',
      'noupper',
      'nolower',
      'nonumbers',
      'nosymbols',
    ]),
    load: () => import('./PasswordBoxSource').then((module) => module.default),
  },
  {
    id: 'random-integer',
    name: 'Random Integer',
    description: 'Generate a random integer in a range of your choosing.',
    defaultInput: 'random 1-6',
    tag: '⚂',
    kind: 'Generate',
    optionKeys: [],
    headless: true,
    load: () =>
      import('./RandomIntegerBoxSource').then((module) => module.default),
  },
  {
    id: 'readable-bytes',
    name: 'Readable Bytes',
    description: 'Turn a comma-separated byte array into a readable string.',
    defaultInput:
      '83, 116, 114, 105, 110, 103, 32, 116, 111, 32, 66, 121, 116, 101, 115',
    tag: '⟶',
    kind: 'Decode',
    optionKeys: [],
    headless: true,
    load: () =>
      import('./ReadableBytesBoxSource').then((module) => module.default),
  },
  {
    id: 'shorten-url',
    name: 'Shorten URL',
    description: 'Generate a short URL with an optional custom alias.',
    defaultInput: 'https://github.com/XiaoXiaoSN/magic-box\n::surl\n',
    tag: '↗',
    kind: 'Transform',
    optionKeys: ['surl', 'shorten'],
    headless: false,
    sideEffects: 'network',
    canHandle: optionMatcher(['surl', 'shorten']),
    load: () =>
      import('./ShortenURLBoxSource').then((module) => module.default),
  },
  {
    id: 'time-format',
    name: 'Time Format',
    description:
      'Convert an RFC 3339 timestamp into Unix seconds and milliseconds.',
    defaultInput: '2025-06-21T19:34:57.530+08:00',
    tag: '⏱',
    kind: 'Time',
    optionKeys: [],
    headless: true,
    load: () =>
      import('./TimeFormatBoxSource').then((module) => module.default),
  },
  {
    id: 'url-decode',
    name: 'URL Decode',
    description: 'Decode percent-encoded strings.',
    defaultInput:
      'https%3A%2F%2Fgithub.com%2FXiaoXiaoSN%2Fmagic-box%3Ftab%3Dreadme',
    tag: '%',
    kind: 'Decode',
    optionKeys: [],
    headless: true,
    load: () => import('./URLDecodeBoxSource').then((module) => module.default),
  },
  {
    id: 'uuid',
    name: 'UUID',
    description:
      'Generate UUID v4 or v7 values, or inspect RFC 9562 version, variant, and embedded timestamps.',
    defaultInput: 'uuid',
    tag: '⚂',
    kind: 'Generate',
    optionKeys: ['uppercase', 'upper'],
    headless: true,
    load: () => import('./UuidBoxSource').then((module) => module.default),
  },
  {
    id: 'timestamp',
    name: 'Timestamp',
    description: 'Convert a Unix timestamp back to a human-readable date.',
    defaultInput: '1735794245',
    tag: '⏱',
    kind: 'Time',
    optionKeys: ['timestamp', 'unix', 'ts'],
    headless: true,
    workerSafe: true,
    canHandle: timestampCanHandle,
    load: () => import('./TimestampBoxSource').then((module) => module.default),
  },
  {
    id: 'base64-encode',
    name: 'Base64 Encode',
    description: 'Encode a string to Base64.',
    defaultInput: 'Hello World',
    tag: '◱',
    kind: 'Encode',
    optionKeys: [],
    headless: true,
    workerSafe: true,
    load: () =>
      import('./Base64BoxSource').then(
        (module) => module.Base64EncodeBoxSource,
      ),
  },
  {
    id: 'word-wrap',
    name: 'Word Wrap',
    description:
      'Wrap text to a column width at word boundaries. Use ::wrap=N for width N (default 80).',
    defaultInput: 'The quick brown fox jumps over the lazy dog\n::wrap=20',
    tag: '#',
    kind: 'Transform',
    defaultDisabled: true,
    optionKeys: ['wrap', 'wordwrap'],
    headless: true,
    canHandle: optionMatcher(['wrap', 'wordwrap']),
    load: () => import('./WordWrapBoxSource').then((module) => module.default),
  },
  {
    id: 'a1z26',
    name: 'A1Z26',
    description:
      'Encode letters to their position numbers (A=1..Z=26) or decode numbers back to letters.',
    defaultInput: 'hello\n::a1z26',
    tag: '#',
    kind: 'Encode',
    defaultDisabled: true,
    optionKeys: ['a1z26', 'a1z26encode', 'a1z26decode'],
    headless: true,
    canHandle: optionMatcher(['a1z26', 'a1z26encode', 'a1z26decode']),
    load: () => import('./A1Z26BoxSource').then((module) => module.default),
  },
  {
    id: 'ascii-code',
    name: 'ASCII Code',
    description:
      'Look up a character or a code point: decimal, hex, octal, binary, and the glyph.',
    defaultInput: 'A\n::ascii',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['ascii', 'charcode'],
    headless: true,
    canHandle: optionMatcher(['ascii', 'charcode']),
    load: () =>
      import('./AsciiTableBoxSource').then((module) => module.default),
  },
  {
    id: 'aspect-ratio',
    name: 'Aspect Ratio',
    description:
      'Simplify width x height into an aspect ratio (e.g. 1920x1080 → 16:9).',
    defaultInput: '1920x1080\n::ratio',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['ratio', 'aspect'],
    headless: true,
    canHandle: optionMatcher(['ratio', 'aspect']),
    load: () =>
      import('./AspectRatioBoxSource').then((module) => module.default),
  },
  {
    id: 'base32',
    name: 'Base32',
    description:
      'RFC 4648 Base32 encode/decode. ::base32 to encode, ::base32decode to decode.',
    defaultInput: 'hello\n::base32',
    tag: '#',
    kind: 'Encode',
    defaultDisabled: true,
    optionKeys: ['base32', 'base32encode', 'base32decode'],
    headless: true,
    canHandle: optionMatcher(['base32', 'base32encode', 'base32decode']),
    load: () => import('./Base32BoxSource').then((module) => module.default),
  },
  {
    id: 'base58',
    name: 'Base58',
    description:
      'Encode text to Base58 (Bitcoin alphabet) or decode Base58 back to text.',
    defaultInput: 'Hello World!\n::base58',
    tag: '#',
    kind: 'Encode',
    defaultDisabled: true,
    optionKeys: ['base58', 'base58encode', 'base58decode'],
    headless: true,
    canHandle: optionMatcher(['base58', 'base58encode', 'base58decode']),
    load: () => import('./Base58BoxSource').then((module) => module.default),
  },
  {
    id: 'base62',
    name: 'Base62',
    description:
      'Encode a non-negative integer to Base62, or decode a Base62 string to a number.',
    defaultInput: '123456789\n::base62',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['base62', 'base62encode', 'base62decode'],
    headless: true,
    canHandle: optionMatcher(['base62', 'base62encode', 'base62decode']),
    load: () => import('./Base62BoxSource').then((module) => module.default),
  },
  {
    id: 'base85',
    name: 'Base85',
    description:
      'Encode text to Ascii85 (Base85) or decode Ascii85 back to text.',
    defaultInput: 'hello\n::base85',
    tag: '#',
    kind: 'Encode',
    defaultDisabled: true,
    optionKeys: ['base85', 'base85encode', 'base85decode', 'ascii85'],
    headless: true,
    canHandle: base85OptionMatcher,
    load: () => import('./Base85BoxSource').then((module) => module.default),
  },
  {
    id: 'base91',
    name: 'basE91',
    description: 'Encode text to basE91 or decode a basE91 string.',
    defaultInput: 'hello\n::base91',
    tag: '#',
    kind: 'Encode',
    defaultDisabled: true,
    optionKeys: ['base91', 'base91encode', 'base91decode'],
    headless: true,
    canHandle: optionMatcher(['base91', 'base91encode', 'base91decode']),
    load: () => import('./Base91BoxSource').then((module) => module.default),
  },
  {
    id: 'text-to-binary',
    name: 'Text to Binary',
    description:
      'Convert text to space-separated 8-bit binary (UTF-8), or binary back to text.',
    defaultInput: 'Hi\n::binary',
    tag: '#',
    kind: 'Encode',
    defaultDisabled: true,
    optionKeys: ['binary', 'tobinary', 'binarydecode', 'frombinary'],
    headless: true,
    canHandle: optionMatcher([
      'binary',
      'tobinary',
      'binarydecode',
      'frombinary',
    ]),
    load: () =>
      import('./BinaryTextBoxSource').then((module) => module.default),
  },
  {
    id: 'bmi',
    name: 'BMI',
    description:
      'Compute Body Mass Index. Input: "<weight>kg <height>m" or "<weight>lb <height>in".',
    defaultInput: '70kg 1.75m\n::bmi',
    tag: '#',
    kind: 'Calculate',
    defaultDisabled: true,
    optionKeys: ['bmi'],
    headless: true,
    canHandle: optionMatcher(['bmi']),
    load: () => import('./BmiBoxSource').then((module) => module.default),
  },
  {
    id: 'dice-roll',
    name: 'Dice Roll',
    description:
      'Roll six-sided dice. Specify a count from 1 to 20; defaults to 1. ::roll or ::dice=3.',
    defaultInput: '::roll',
    tag: '#',
    kind: 'Generate',
    defaultDisabled: true,
    optionKeys: ['roll', 'dice'],
    headless: true,
    canHandle: optionMatcher(['roll', 'dice']),
    load: () => import('./DiceRollBoxSource').then((module) => module.default),
  },
  {
    id: 'easter',
    name: 'Easter',
    description:
      'Compute the date of Easter Sunday (Gregorian) and Lunar New Year for a given year.',
    defaultInput: '2025\n::easter',
    tag: '#',
    kind: 'Calculate',
    defaultDisabled: true,
    optionKeys: ['easter', 'lny', 'cny', 'lunarnewyear'],
    headless: true,
    canHandle: optionMatcher(['easter', 'lny', 'cny', 'lunarnewyear']),
    load: () => import('./EasterBoxSource').then((module) => module.default),
  },
  {
    id: 'fraction',
    name: 'Fraction',
    description:
      'Convert a decimal to a simplified fraction, or a fraction (a/b) to a decimal.',
    defaultInput: '0.75\n::fraction',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['fraction', 'tofraction'],
    headless: true,
    canHandle: optionMatcher(['fraction', 'tofraction']),
    load: () => import('./FractionBoxSource').then((module) => module.default),
  },
  {
    id: 'frequency',
    name: 'Frequency',
    description: 'Count character frequencies in the input, sorted by count.',
    defaultInput: 'hello world\n::freq',
    tag: '#',
    kind: 'Analyze',
    defaultDisabled: true,
    optionKeys: ['freq', 'frequency'],
    headless: true,
    canHandle: optionMatcher(['freq', 'frequency']),
    load: () => import('./FrequencyBoxSource').then((module) => module.default),
  },
  {
    id: 'gcd-lcm',
    name: 'GCD / LCM',
    description:
      'Compute the GCD and LCM of a list of integers (comma or space separated).',
    defaultInput: '12, 18, 24\n::gcd',
    tag: '#',
    kind: 'Calculate',
    defaultDisabled: true,
    optionKeys: ['gcd', 'lcm'],
    headless: true,
    canHandle: optionMatcher(['gcd', 'lcm']),
    load: () => import('./GcdLcmBoxSource').then((module) => module.default),
  },
  {
    id: 'distance',
    name: 'Distance',
    description:
      'Great-circle distance between two coordinates. Input: "lat1,lng1 to lat2,lng2".',
    defaultInput: '40.7128,-74.0060 to 51.5074,-0.1278\n::haversine',
    tag: '#',
    kind: 'Calculate',
    defaultDisabled: true,
    optionKeys: ['haversine', 'distance'],
    headless: true,
    canHandle: optionMatcher(['haversine', 'distance']),
    load: () => import('./HaversineBoxSource').then((module) => module.default),
  },
  {
    id: 'line-tools',
    name: 'Line Tools',
    description: 'De-duplicate or reverse the lines of a text block.',
    defaultInput: 'banana\napple\ncherry\napple\n::uniquelines',
    tag: '#',
    kind: 'Transform',
    defaultDisabled: true,
    optionKeys: ['uniquelines', 'reverselines'],
    headless: true,
    canHandle: optionMatcher(['uniquelines', 'reverselines']),
    load: () => import('./LineToolsBoxSource').then((module) => module.default),
  },
  {
    id: 'power-convert',
    name: 'Power Convert',
    description: 'Convert power between W, kW, mW, MW, hp, PS, BTU/h.',
    defaultInput: '100 hp\n::power',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['power'],
    headless: true,
    canHandle: optionMatcher(['power']),
    load: () =>
      import('./PowerConvertBoxSource').then((module) => module.default),
  },
  {
    id: 'semver',
    name: 'Semver',
    description:
      'Parse and validate a Semantic Version string into its components.',
    defaultInput: '1.2.3-beta.1+build.5\n::semver',
    tag: '#',
    kind: 'Analyze',
    defaultDisabled: true,
    optionKeys: ['semver'],
    headless: true,
    canHandle: optionMatcher(['semver']),
    load: () => import('./SemverBoxSource').then((module) => module.default),
  },
  {
    id: 'snowflake',
    name: 'Snowflake',
    description:
      'Parse a Snowflake ID (Discord/Twitter) into its timestamp and components.',
    defaultInput: '175928847299117063\n::snowflake',
    tag: '#',
    kind: 'Analyze',
    defaultDisabled: true,
    optionKeys: ['snowflake', 'epoch'],
    headless: true,
    canHandle: optionMatcher(['snowflake', 'epoch']),
    load: () => import('./SnowflakeBoxSource').then((module) => module.default),
  },
  {
    id: 'sort-lines',
    name: 'Sort Lines',
    description:
      'Sort the lines of text. ::sortlines (asc), modifiers ::desc, ::numeric, ::unique, ::ci (case-insensitive).',
    defaultInput: 'banana\napple\ncherry\n::sortlines',
    tag: '#',
    kind: 'Transform',
    defaultDisabled: true,
    optionKeys: [
      'sortlines',
      'sort',
      'numeric',
      'ci',
      'caseinsensitive',
      'desc',
      'reverse',
      'unique',
      'uniq',
    ],
    headless: true,
    workerSafe: true,
    canHandle: optionMatcher([
      'sortlines',
      'sort',
      'numeric',
      'ci',
      'caseinsensitive',
      'desc',
      'reverse',
      'unique',
      'uniq',
    ]),
    load: () => import('./SortLinesBoxSource').then((module) => module.default),
  },
  {
    id: 'soundex',
    name: 'Soundex',
    description:
      'Compute the American Soundex phonetic code for each word in the input.',
    defaultInput: 'Robert\n::soundex',
    tag: '#',
    kind: 'Analyze',
    defaultDisabled: true,
    optionKeys: ['soundex'],
    headless: true,
    canHandle: optionMatcher(['soundex']),
    load: () => import('./SoundexBoxSource').then((module) => module.default),
  },
  {
    id: 'speed-convert',
    name: 'Speed Convert',
    description: 'Convert a speed between m/s, km/h, mph, knots, and ft/s.',
    defaultInput: '100 km/h\n::speed',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['speed'],
    headless: true,
    canHandle: optionMatcher(['speed']),
    load: () =>
      import('./SpeedConvertBoxSource').then((module) => module.default),
  },
  {
    id: 'subnet',
    name: 'Subnet',
    description:
      'Calculate IPv4 CIDR or IP/netmask subnets, split a network, and test membership with ::subnet.',
    defaultInput: '192.168.1.10/24\n::subnet',
    tag: '#',
    kind: 'Analyze',
    defaultDisabled: true,
    optionKeys: ['subnet', 'cidr', 'split', 'contains'],
    headless: true,
    canHandle: optionMatcher(['subnet', 'cidr', 'split', 'contains']),
    load: () => import('./SubnetBoxSource').then((module) => module.default),
  },
  {
    id: 'temperature',
    name: 'Temperature',
    description:
      'Convert a temperature between Celsius, Fahrenheit and Kelvin. e.g. "100C ::temp".',
    defaultInput: '100C\n::temp',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['temp', 'temperature'],
    headless: true,
    canHandle: optionMatcher(['temp', 'temperature']),
    load: () =>
      import('./TemperatureBoxSource').then((module) => module.default),
  },
  {
    id: 'text-diff',
    name: 'Text Diff',
    description:
      'Compare two texts with ::diff, compare JSON with ::jsondiff, or separate two texts with --- and use ::textdiff.',
    defaultInput: 'foo\nbar\n---\nfoo\nbaz\n::textdiff',
    tag: '#',
    kind: 'Analyze',
    optionKeys: [
      'diff',
      'jsondiff',
      'textdiff',
      'linediff',
      'lang',
      'language',
      'l',
    ],
    headless: true,
    canHandle: optionMatcher([
      'diff',
      'jsondiff',
      'textdiff',
      'linediff',
      'lang',
      'language',
      'l',
    ]),
    load: () => import('./TextDiffBoxSource').then((module) => module.default),
  },
  {
    id: 'text-reverse',
    name: 'Text Reverse',
    description:
      'Reverse the characters of the input string without splitting grapheme clusters.',
    defaultInput: 'hello 😀\n::reverse',
    tag: '#',
    kind: 'Transform',
    defaultDisabled: true,
    optionKeys: ['reverse', 'reversetext'],
    headless: true,
    canHandle: optionMatcher(['reverse', 'reversetext']),
    load: () =>
      import('./TextReverseBoxSource').then((module) => module.default),
  },
  {
    id: 'twos-complement',
    name: "Two's Complement",
    description:
      "Show the two's-complement binary/hex of an integer at a bit width. ::twos=<bits> (default 8).",
    defaultInput: '-42\n::twos=8',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['twos', 'twoscomplement'],
    headless: true,
    canHandle: optionMatcher(['twos', 'twoscomplement']),
    load: () =>
      import('./TwosComplementBoxSource').then((module) => module.default),
  },
  {
    id: 'ulid',
    name: 'ULID',
    description:
      'Generate a ULID (::ulid) or decode the timestamp of an existing ULID (::ulid=<ulid> or ::ulidparse).',
    defaultInput: '::ulid',
    tag: '#',
    kind: 'Generate',
    defaultDisabled: true,
    optionKeys: ['ulid', 'ulidparse'],
    headless: true,
    canHandle: optionMatcher(['ulid', 'ulidparse']),
    load: () => import('./UlidBoxSource').then((module) => module.default),
  },
  {
    id: 'unicode-normalize',
    name: 'Unicode Normalize',
    description:
      'Normalize text to a Unicode form (NFC/NFD/NFKC/NFKD). ::normalize=nfc (default NFC).',
    defaultInput: 'café\n::normalize=nfd',
    tag: '#',
    kind: 'Transform',
    defaultDisabled: true,
    optionKeys: ['normalize', 'unicodenormalize'],
    headless: true,
    canHandle: optionMatcher(['normalize', 'unicodenormalize']),
    load: () =>
      import('./UnicodeNormalizeBoxSource').then((module) => module.default),
  },
  {
    id: 'unit-converter',
    name: 'Unit Converter',
    description:
      'Convert units automatically for length, area, volume, mass, temperature, speed, pressure, power, energy, data size, data rate, and time (e.g. 100 km, 50 MB to GB, 37 C).',
    defaultInput: '100 km to mi',
    tag: '⇄',
    kind: 'Convert',
    optionKeys: ['unit', 'convert'],
    headless: true,
    workerSafe: true,
    load: () =>
      import('./UnitConverterBoxSource').then((module) => module.default),
  },
  {
    id: 'week-number',
    name: 'Week Number',
    description:
      'Compute the ISO 8601 week number (and weekday, day-of-year) for a date.',
    defaultInput: '2024-01-01\n::weeknum',
    tag: '#',
    kind: 'Analyze',
    defaultDisabled: true,
    optionKeys: ['weeknum', 'isoweek'],
    headless: true,
    workerSafe: true,
    canHandle: optionMatcher(['weeknum', 'isoweek']),
    load: () =>
      import('./WeekNumberBoxSource').then((module) => module.default),
  },
  {
    id: 'whitespace-clean',
    name: 'Whitespace Clean',
    description:
      'Trim each line, collapse internal whitespace runs, and remove blank lines.',
    defaultInput: '  hello   world  \n\n\n  foo  bar\n::clean',
    tag: '#',
    kind: 'Transform',
    defaultDisabled: true,
    optionKeys: ['clean', 'cleanws'],
    headless: true,
    canHandle: optionMatcher(['clean', 'cleanws']),
    load: () =>
      import('./WhitespaceCleanBoxSource').then((module) => module.default),
  },
  {
    id: 'words-to-number',
    name: 'Words to Number',
    description:
      'Parse English number words into an integer (e.g. "one thousand two hundred" → 1200).',
    defaultInput: 'one million two hundred thirty-four thousand\n::wordstonum',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['wordstonum', 'wordstonumber'],
    headless: true,
    canHandle: optionMatcher(['wordstonum', 'wordstonumber']),
    load: () =>
      import('./WordsToNumberBoxSource').then((module) => module.default),
  },
  {
    id: 'zodiac-sign',
    name: 'Zodiac Sign',
    description:
      'Determine the Western zodiac sign for a date (MM-DD or YYYY-MM-DD).',
    defaultInput: '03-21\n::zodiac',
    tag: '#',
    kind: 'Calculate',
    defaultDisabled: true,
    optionKeys: ['zodiac', 'starsign'],
    headless: true,
    canHandle: optionMatcher(['zodiac', 'starsign']),
    load: () => import('./ZodiacBoxSource').then((module) => module.default),
  },
  {
    id: 'word-count',
    name: 'Word Count',
    description: 'Count the lines, words and characters in any input.',
    defaultInput: "There are so many sounds in the world.\ni'mdifficult\n",
    tag: '#',
    kind: 'Analyze',
    optionKeys: [],
    headless: true,
    load: () => import('./WordCountBoxSource').then((module) => module.default),
  },
  {
    id: 'workflow',
    name: 'Workflow',
    description:
      'Replay a local sequence of Base64 decode, JSON Pointer and JSON formatting with ::workflow.',
    defaultInput:
      'eyJwYXlsb2FkIjp7Im4iOjQyfX0=\n::workflow={"version":1,"steps":[{"tool":"base64-decode"},{"tool":"json-pointer","pointer":"/payload"},{"tool":"json-format"}]}',
    tag: '→',
    kind: 'Transform',
    optionKeys: ['workflow'],
    headless: true,
    workerSafe: true,
    canHandle: optionMatcher(['workflow']),
    load: () => import('./WorkflowBoxSource').then((module) => module.default),
  },
  {
    id: 'markdown-toc',
    name: 'Markdown TOC',
    description:
      'Generate a table of contents (nested bullet list with anchor links) from Markdown headings.',
    defaultInput: '# Title\n## Section A\n### Sub\n## Section B\n::toc',
    tag: '#',
    kind: 'Transform',
    defaultDisabled: true,
    optionKeys: ['toc', 'tableofcontents'],
    headless: true,
    canHandle: optionMatcher(['toc', 'tableofcontents']),
    load: () =>
      import('./MarkdownTocBoxSource').then((module) => module.default),
  },
  {
    id: 'punycode',
    name: 'Punycode',
    description:
      'Convert an internationalized domain name to/from its Punycode (xn--) ASCII form.',
    defaultInput: 'münchen.de\n::punycode',
    tag: '#',
    kind: 'Encode',
    defaultDisabled: true,
    optionKeys: [
      'punycode',
      'punycodeencode',
      'idn',
      'punycodedecode',
      'idndecode',
    ],
    headless: true,
    canHandle: optionMatcher([
      'punycode',
      'punycodeencode',
      'idn',
      'punycodedecode',
      'idndecode',
    ]),
    load: () => import('./PunycodeBoxSource').then((module) => module.default),
  },
  {
    id: 'radix-convert',
    name: 'Radix Convert',
    description:
      'Convert an integer between arbitrary bases (2-36). e.g. ::radix=16:2 for hex→binary.',
    defaultInput: 'ff\n::radix=16:2',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['radix', 'baseconvert'],
    headless: true,
    canHandle: optionMatcher(['radix', 'baseconvert']),
    load: () => import('./RadixBoxSource').then((module) => module.default),
  },
  {
    id: 'query-string',
    name: 'Query String',
    description:
      'Convert a URL query string to JSON, or a flat JSON object to a query string.',
    defaultInput: 'a=1&b=2&b=3\n::qs',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['qs', 'querystring'],
    headless: true,
    canHandle: optionMatcher(['qs', 'querystring']),
    load: () =>
      import('./QueryStringBoxSource').then((module) => module.default),
  },
  {
    id: 'hex-dump',
    name: 'Hex Dump',
    description:
      'Produce a canonical hex + ASCII dump of the input (like hexdump -C).',
    defaultInput: 'Hello, World!\n::hexdump',
    tag: '#',
    kind: 'Analyze',
    defaultDisabled: true,
    optionKeys: ['hexdump', 'xxd'],
    headless: true,
    canHandle: optionMatcher(['hexdump', 'xxd']),
    load: () => import('./HexDumpBoxSource').then((module) => module.default),
  },
  {
    id: 'text-to-hex',
    name: 'Text to Hex',
    description:
      'Convert text to a hex string (UTF-8) or decode a hex string back to text.',
    defaultInput: 'Hi\n::hex',
    tag: '#',
    kind: 'Encode',
    defaultDisabled: true,
    optionKeys: ['hex', 'tohex', 'hexdecode', 'fromhex'],
    headless: true,
    canHandle: optionMatcher(['hex', 'tohex', 'hexdecode', 'fromhex']),
    load: () => import('./HexTextBoxSource').then((module) => module.default),
  },
  {
    id: 'url-parse',
    name: 'URL Parse',
    description:
      'Break a URL into protocol, host, port, path, query, and hash.',
    defaultInput:
      'https://user:pass@example.com:8080/a/b?x=1&y=2#frag\n::urlparse',
    tag: '#',
    kind: 'Analyze',
    defaultDisabled: true,
    optionKeys: ['urlparse', 'parseurl'],
    headless: true,
    canHandle: optionMatcher(['urlparse', 'parseurl']),
    load: () => import('./UrlParseBoxSource').then((module) => module.default),
  },
  {
    id: 'readable-text-color',
    name: 'Readable Text Color',
    description:
      'Given a background hex color, pick the readable foreground (black or white) and the WCAG contrast.',
    defaultInput: '#3498db\n::oncolor',
    tag: '#',
    kind: 'Analyze',
    defaultDisabled: true,
    optionKeys: ['oncolor', 'textcolor'],
    headless: true,
    canHandle: optionMatcher(['oncolor', 'textcolor']),
    load: () => import('./OnColorBoxSource').then((module) => module.default),
  },
  {
    id: 'credit-card-info',
    name: 'Credit Card Info',
    description:
      'Detect the card brand from a number and check Luhn validity (masks the number).',
    defaultInput: '4111111111111111\n::cardinfo',
    tag: '#',
    kind: 'Validate',
    defaultDisabled: true,
    optionKeys: ['cardtype', 'creditcard', 'cardinfo'],
    headless: true,
    canHandle: optionMatcher(['cardtype', 'creditcard', 'cardinfo']),
    load: () =>
      import('./CreditCardInfoBoxSource').then((module) => module.default),
  },
  {
    id: 'glob-to-regex',
    name: 'Glob to Regex',
    description:
      'Convert a shell glob pattern (*, ?, [...], **) into an anchored regular expression.',
    defaultInput: 'src/**/*.ts\n::glob2regex',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['glob2regex', 'globregex'],
    headless: true,
    canHandle: optionMatcher(['glob2regex', 'globregex']),
    load: () =>
      import('./GlobToRegexBoxSource').then((module) => module.default),
  },
  {
    id: 'hsv',
    name: 'HSV',
    description: 'Convert a color between hex/RGB and HSV (HSB).',
    defaultInput: '#ff6347\n::hsv',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['hsv', 'hsb'],
    headless: true,
    canHandle: optionMatcher(['hsv', 'hsb']),
    load: () => import('./HsvBoxSource').then((module) => module.default),
  },
  {
    id: 'ipv6',
    name: 'IPv6',
    description: 'Expand and compress an IPv6 address (RFC 5952).',
    defaultInput: '2001:db8::1\n::ipv6',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['ipv6'],
    headless: true,
    canHandle: optionMatcher(['ipv6']),
    load: () => import('./Ipv6BoxSource').then((module) => module.default),
  },
  {
    id: 'ieee-754',
    name: 'IEEE 754',
    description:
      'Show the IEEE-754 (double + single) bit representation of a number, or decode a hex pattern back to a float.',
    defaultInput: '3.14\n::ieee754',
    tag: '#',
    kind: 'Analyze',
    defaultDisabled: true,
    optionKeys: ['ieee754', 'floatbits'],
    headless: true,
    canHandle: optionMatcher(['ieee754', 'floatbits']),
    load: () => import('./Ieee754BoxSource').then((module) => module.default),
  },
  {
    id: 'mac-address',
    name: 'MAC Address',
    description:
      'Normalize a MAC address and show its formats, OUI prefix, and flags.',
    defaultInput: '01:23:45:67:89:ab\n::mac',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['mac', 'macaddress'],
    headless: true,
    canHandle: optionMatcher(['mac', 'macaddress']),
    load: () =>
      import('./MacAddressBoxSource').then((module) => module.default),
  },
  {
    id: 'morse-code',
    name: 'Morse Code',
    description: 'Encode text to Morse code or decode Morse code back to text.',
    defaultInput: 'SOS\n::morse',
    tag: '·',
    kind: 'Encode',
    defaultDisabled: true,
    optionKeys: ['morse', 'morseencode', 'morsedecode'],
    headless: true,
    canHandle: optionMatcher(['morse', 'morseencode', 'morsedecode']),
    load: () => import('./MorseCodeBoxSource').then((module) => module.default),
  },
  {
    id: 'port-lookup',
    name: 'Port Lookup',
    description: 'Look up a well-known port number or service name. ::port',
    defaultInput: '443\n::port',
    tag: '#',
    kind: 'Decode',
    defaultDisabled: true,
    optionKeys: ['port', 'portlookup'],
    headless: true,
    canHandle: optionMatcher(['port', 'portlookup']),
    load: () =>
      import('./PortLookupBoxSource').then((module) => module.default),
  },
  {
    id: 'unicode-escape',
    name: 'Unicode Escape',
    description:
      'Escape text to \\uXXXX sequences, or unescape \\uXXXX / \\u{...} back to text.',
    defaultInput: 'héllo 😀\n::unicodeescape',
    tag: '#',
    kind: 'Encode',
    defaultDisabled: true,
    optionKeys: ['unicodeescape', 'uescape', 'unicodeunescape', 'uunescape'],
    headless: true,
    supportsLargeInput: true,
    canHandle: optionMatcher([
      'unicodeescape',
      'uescape',
      'unicodeunescape',
      'uunescape',
    ]),
    load: () =>
      import('./UnicodeEscapeBoxSource').then((module) => module.default),
  },
  {
    id: 'hmac',
    name: 'HMAC',
    description:
      'Compute HMAC of the input with a key: ::hmac=<key>. Select algorithms with ::sha256, ::sha1, ::sha512 (default: all); each also accepts the key, e.g. ::sha512=<key>.',
    defaultInput: 'The quick brown fox jumps over the lazy dog\n::hmac=key',
    tag: '#',
    kind: 'Encode',
    defaultDisabled: true,
    optionKeys: [
      'hmac',
      'hmacsha1',
      'hmacsha256',
      'hmacsha512',
      'sha1',
      'sha256',
      'sha512',
    ],
    headless: true,
    canHandle: optionMatcher([
      'hmac',
      'hmacsha1',
      'hmacsha256',
      'hmacsha512',
      'sha1',
      'sha256',
      'sha512',
    ]),
    load: () => import('./HmacBoxSource').then((module) => module.default),
  },
  {
    id: 'pbkdf2',
    name: 'PBKDF2',
    description:
      'Derive a key from the input password: ::pbkdf2=<salt>. Options ::iterations=<n>, ::dklen=<bytes>, and the PRF via ::prf=sha256|sha1|sha512 or bare ::sha256/::sha1/::sha512 (default HMAC-SHA256).',
    defaultInput: 'password\n::pbkdf2=salt',
    tag: '#',
    kind: 'Encode',
    defaultDisabled: true,
    optionKeys: [
      'pbkdf2',
      'prf',
      'iterations',
      'dklen',
      'sha1',
      'sha256',
      'sha512',
    ],
    headless: true,
    workerSafe: true,
    canHandle: optionMatcher([
      'pbkdf2',
      'prf',
      'iterations',
      'dklen',
      'sha1',
      'sha256',
      'sha512',
    ]),
    load: () => import('./Pbkdf2BoxSource').then((module) => module.default),
  },
  {
    id: 'local-ai',
    name: 'Local AI',
    description:
      'Run a small language model entirely in this browser with WebGPU: ask, translate, rewrite or summarize. Nothing is downloaded or generated until you ask for it, and prompts never leave the device. ::ai',
    defaultInput: '::ai',
    tag: '✦',
    kind: 'Generate',
    optionKeys: ['ai', 'localai'],
    headless: false,
    canHandle: optionMatcher(['ai', 'localai']),
    load: () => import('./LocalAIBoxSource').then((module) => module.default),
  },
  {
    id: 'crc-32',
    name: 'CRC-32',
    description: 'Compute the CRC-32 (IEEE 802.3) checksum of the input text.',
    defaultInput: 'hello\n::crc32',
    tag: '#',
    kind: 'Encode',
    defaultDisabled: true,
    optionKeys: ['crc32'],
    headless: true,
    canHandle: optionMatcher(['crc32']),
    load: () => import('./Crc32BoxSource').then((module) => module.default),
  },
  {
    id: 'crockford-base32',
    name: 'Crockford Base32',
    description:
      "Encode text to Crockford's Base32 or decode it back (case-insensitive, no padding).",
    defaultInput: 'hello\n::crockford',
    tag: '#',
    kind: 'Encode',
    defaultDisabled: true,
    optionKeys: ['crockford', 'crockfordencode', 'crockforddecode'],
    headless: true,
    canHandle: optionMatcher([
      'crockford',
      'crockfordencode',
      'crockforddecode',
    ]),
    load: () =>
      import('./CrockfordBase32BoxSource').then((module) => module.default),
  },
  {
    id: 'case-converter',
    name: 'Case Converter',
    description:
      'Convert each line between camelCase, PascalCase, snake_case, CONSTANT_CASE, kebab-case, Title Case, dot.case, path/case, Sentence case, lowercase and UPPERCASE. Use ::case to list formats or ::case=<format> to select one.',
    defaultInput: 'XMLHttpRequest userID v2ApiKey\n::case',
    tag: 'Aa',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: [
      'case',
      'camel',
      'camelcase',
      'pascal',
      'pascalcase',
      'snake',
      'snakecase',
      'kebab',
      'kebabcase',
      'constant',
      'constantcase',
      'dot',
      'dotcase',
      'path',
      'pathcase',
      'title',
      'titlecase',
      'sentence',
      'sentencecase',
      'lower',
      'lowercase',
      'upper',
      'uppercase',
    ],
    headless: true,
    canHandle: optionMatcher([
      'case',
      'camel',
      'camelcase',
      'pascal',
      'pascalcase',
      'snake',
      'snakecase',
      'kebab',
      'kebabcase',
      'constant',
      'constantcase',
      'dot',
      'dotcase',
      'path',
      'pathcase',
      'title',
      'titlecase',
      'sentence',
      'sentencecase',
      'lower',
      'lowercase',
      'upper',
      'uppercase',
    ]),
    load: () =>
      import('./CaseConverterBoxSource').then((module) => module.default),
  },
  {
    id: 'certificate-decode',
    name: 'Certificate Decode',
    description: 'Decode PEM X.509 certificates and CA bundles locally. ::cert',
    defaultInput: 'Paste a PEM certificate here\n::cert',
    tag: 'CA',
    kind: 'Decode',
    optionKeys: ['cert', 'certificate', 'ca'],
    headless: true,
    canHandle: certificateCanHandle,
    load: () =>
      import('./CertificateBoxSource').then((module) => module.default),
  },
  {
    id: 'cheat-sheet',
    name: 'Cheat Sheet',
    description:
      'Offline command examples. Enter curl, cheat:git, or ::cheat=jq.',
    defaultInput: 'curl',
    tag: '$',
    kind: 'Reference',
    optionKeys: ['cheat', 'cheatsheet'],
    headless: true,
    load: () =>
      import('./CheatSheetBoxSource').then((module) => module.default),
  },
  {
    id: 'country-flag',
    name: 'Country Flag',
    description:
      'Convert an ISO 3166-1 alpha-2 country code to its flag emoji, or a flag emoji back to its code.',
    defaultInput: 'US\n::flag',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['flag', 'countryflag'],
    headless: true,
    canHandle: optionMatcher(['flag', 'countryflag']),
    load: () =>
      import('./CountryFlagBoxSource').then((module) => module.default),
  },
  {
    id: 'css-to-js',
    name: 'CSS to JS',
    description:
      'Convert CSS declarations and literal React style objects. JS expressions and !important are not supported.',
    defaultInput: 'background-color: red;\nfont-size: 14px;\n::cssjs',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['cssjs', 'csstojs'],
    headless: true,
    canHandle: optionMatcher(['cssjs', 'csstojs']),
    load: () => import('./CssToJsBoxSource').then((module) => module.default),
  },
  {
    id: 'coordinates',
    name: 'Coordinates',
    description:
      'Convert a coordinate between decimal degrees, DDM, DMS, Plus Code, Geohash, UTM, MGRS and geo URI. ::coord shows every format; ::dms, ::pluscode, ::geohash, ::utm, … show just that one. Accepts lat/lng in any of the angle formats, a full Plus Code or a Geohash.',
    defaultInput: '40.446195, -79.948862\n::coord',
    tag: '#',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: [
      'coord',
      'coords',
      'latlng',
      'latlon',
      'dd',
      'decimal',
      'ddm',
      'dms',
      'pluscode',
      'olc',
      'geohash',
      'utm',
      'mgrs',
      'geo',
      'geouri',
    ],
    headless: true,
    legacyNames: ['DMS Coordinates'],
    canHandle: optionMatcher([
      'coord',
      'coords',
      'latlng',
      'latlon',
      'dd',
      'decimal',
      'ddm',
      'dms',
      'pluscode',
      'olc',
      'geohash',
      'utm',
      'mgrs',
      'geo',
      'geouri',
    ]),
    load: () =>
      import('./CoordinateBoxSource').then((module) => module.default),
  },
  {
    id: 'html-entities',
    name: 'HTML Entities',
    description:
      'Decode HTML5 character references without parsing markup, or encode text with ::htmlencode (add =all to encode non-ASCII characters).',
    defaultInput: '&amp;lt; &#x1F600;\n::htmldecode',
    tag: '&',
    kind: 'Encode',
    defaultDisabled: true,
    optionKeys: ['htmlencode', 'htmldecode'],
    headless: true,
    canHandle: htmlEntityCanHandle,
    load: () =>
      import('./HtmlEntityBoxSource').then((module) => module.default),
  },
  {
    id: 'http-status',
    name: 'HTTP Status',
    description:
      'Look up an IANA-assigned HTTP status by code or exact reason phrase with ::http, http 502, or status 404.',
    defaultInput: '404\n::http',
    tag: 'HTTP',
    kind: 'Decode',
    defaultDisabled: true,
    optionKeys: ['http'],
    headless: true,
    canHandle: httpStatusCanHandle,
    load: () =>
      import('./HttpStatusBoxSource').then((module) => module.default),
  },
  {
    id: 'chmod-calculator',
    name: 'chmod Calculator',
    description:
      'Convert absolute octal, rwx symbolic, and u/g/o permission modes with ::chmod. Use ::umask=022 for standard new-file and directory permissions.',
    defaultInput: '4755\n::chmod',
    tag: 'rwx',
    kind: 'Convert',
    defaultDisabled: true,
    optionKeys: ['chmod', 'umask'],
    headless: true,
    canHandle: optionMatcher(['chmod', 'umask']),
    load: () => import('./ChmodBoxSource').then((module) => module.default),
  },
];

export const sourceManifest = definitions;
export const boxSources: LazyBoxSource[] = definitions.map(createLazyBoxSource);

// these overlaps are intentional because the same directive has a defined
// meaning in each listed source. every other option key belongs to one source.
export const sharedOptionOwners: Readonly<Record<string, readonly string[]>> = {
  json: ['data-converter', 'csv'],
  l: ['base64-decode', 'cron-expression', 'text-diff'],
  lang: ['base64-decode', 'cron-expression', 'text-diff'],
  language: ['base64-decode', 'text-diff'],
  reverse: ['sort-lines', 'text-reverse'],
  sha1: ['hash', 'hmac', 'pbkdf2'],
  sha256: ['hash', 'hmac', 'pbkdf2'],
  sha512: ['hash', 'hmac', 'pbkdf2'],
  tojson: ['data-converter', 'csv'],
  upper: ['uuid', 'case-converter'],
  uppercase: ['uuid', 'case-converter'],
};

export const getBoxSource = (idOrName: string): LazyBoxSource | null =>
  boxSources.find(
    (source) =>
      source.id === idOrName ||
      source.name === idOrName ||
      source.legacyNames?.includes(idOrName),
  ) ?? null;
