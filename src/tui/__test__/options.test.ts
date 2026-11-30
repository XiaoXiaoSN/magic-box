import {
  getLocale,
  getTimezoneOffset,
  setRuntimePrefs,
} from '@functions/runtimePrefs';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyTerminalPreferences,
  parseArguments,
  withTerminalDirectives,
} from '../options';

afterEach(() =>
  setRuntimePrefs({ timezoneOffset: 8, timezoneMode: 'fixed', locale: 'en' }),
);

describe('terminal preferences and argument parsing', () => {
  it('parses options, negative timezones and the literal-input boundary', () => {
    expect(
      parseArguments([
        '--timezone',
        '-5',
        '--locale',
        'tw',
        '--json',
        '--',
        '--literal',
      ]),
    ).toMatchObject({
      timezoneOffset: -5,
      locale: 'zh_TW',
      json: true,
      input: '--literal',
      hasInput: true,
    });
  });
  it('places argument directives on separate lines and supports source filters', () => {
    const options = parseArguments([
      'uuid',
      '::uppercase',
      '--only',
      'uuid,Color',
      '--only',
      'Math Expression',
      '-o',
      'locale=tw',
    ]);
    expect(options).toMatchObject({
      input: 'uuid',
      hasInput: true,
      only: ['uuid', 'Color', 'Math Expression'],
      directives: ['uppercase', 'locale=tw'],
    });
    expect(withTerminalDirectives(options.input, options.directives)).toBe(
      'uuid\n::uppercase\n::locale=tw',
    );
  });
  it('does not count directives as input and preserves quoted multiline text', () => {
    expect(parseArguments(['::uppercase'])).toMatchObject({
      input: '',
      hasInput: false,
      directives: ['uppercase'],
    });
    expect(
      parseArguments(['first line\nsecond line', '::uppercase']),
    ).toMatchObject({
      input: 'first line\nsecond line',
      hasInput: true,
      directives: ['uppercase'],
    });
    expect(parseArguments(['--', '::uppercase'])).toMatchObject({
      input: '',
      hasInput: false,
      directives: ['uppercase'],
    });
  });
  it('parses raw mode and options after the explicit flag boundary as input', () => {
    expect(
      parseArguments(['--raw', '--', '--json', '::uppercase']),
    ).toMatchObject({
      raw: true,
      json: false,
      input: '--json',
      directives: ['uppercase'],
      hasInput: true,
    });
  });
  it.each([
    ['--timezone'],
    ['--timezone', 'NaN'],
    ['--timezone', '15'],
    ['--locale', 'invalid'],
    ['--unknown'],
    ['--opt', 'bad key=value'],
    ['--json', '--raw'],
    ['--only', 'uuid,'],
  ])('rejects invalid arguments %j', (...args) => {
    expect(() => parseArguments(args)).toThrow();
  });
  it('shares web timezone defaults and accepts exported preferences', () => {
    const options = parseArguments([]);
    applyTerminalPreferences(options);
    expect(getTimezoneOffset()).toBe(8);
    applyTerminalPreferences(options, {
      timezoneOffset: -3,
      locale: 'tw',
      theme: 'dark',
    });
    expect(getTimezoneOffset()).toBe(-3);
    expect(getLocale()).toBe('zh_TW');
  });
  it('gives explicit arguments priority over the preferences file', () => {
    applyTerminalPreferences(
      parseArguments(['--timezone', '0', '--locale', 'en']),
      { timezoneOffset: 8, locale: 'tw' },
    );
    expect(getTimezoneOffset()).toBe(0);
    expect(getLocale()).toBe('en');
  });
  it('reads the timezone and locale from a version 1 web backup', () => {
    const backup = {
      version: 1,
      prefs: { timezoneOffset: -5, timezoneMode: 'fixed' },
      locale: 'tw',
      settings: { boxes: {} },
    };
    applyTerminalPreferences(parseArguments([]), backup);
    expect(getTimezoneOffset()).toBe(-5);
    expect(getLocale()).toBe('zh_TW');

    applyTerminalPreferences(
      parseArguments(['--timezone', '0', '--locale', 'en']),
      backup,
    );
    expect(getTimezoneOffset()).toBe(0);
    expect(getLocale()).toBe('en');
  });
  it('preserves imported system offsets per date until a fixed CLI override', () => {
    const previousTZ = process.env.TZ;
    process.env.TZ = 'America/New_York';
    try {
      const winter = new Date('2026-01-15T12:00:00Z');
      const summer = new Date('2026-07-15T12:00:00Z');
      const systemPrefs = { timezoneOffset: 8, timezoneMode: 'system' };
      const systemBackup = { version: 1, prefs: systemPrefs, locale: 'en' };
      applyTerminalPreferences(parseArguments([]), systemBackup);
      expect([getTimezoneOffset(winter), getTimezoneOffset(summer)]).toEqual([
        -5, -4,
      ]);
      applyTerminalPreferences(
        parseArguments(['--timezone', '0']),
        systemPrefs,
      );
      expect([getTimezoneOffset(winter), getTimezoneOffset(summer)]).toEqual([
        0, 0,
      ]);
      applyTerminalPreferences(parseArguments([]), { timezoneOffset: 8 });
      expect([getTimezoneOffset(winter), getTimezoneOffset(summer)]).toEqual([
        8, 8,
      ]);
    } finally {
      if (previousTZ === undefined) delete process.env.TZ;
      else process.env.TZ = previousTZ;
    }
  });
  it.each([
    null,
    [],
    { timezoneOffset: '8' },
    { timezoneOffset: 99 },
    { timezoneMode: 'unknown' },
    { locale: 'other' },
    { version: 1, prefs: [] },
    { version: 1, prefs: { timezoneOffset: '8' } },
  ])('rejects malformed preferences %j', (saved) => {
    expect(() => applyTerminalPreferences(parseArguments([]), saved)).toThrow();
  });
  it('reports an unsupported web backup version', () => {
    expect(() =>
      applyTerminalPreferences(parseArguments([]), { version: 2, prefs: {} }),
    ).toThrow('Unsupported settings backup version');
  });
});
