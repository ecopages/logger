import { afterEach, beforeEach, describe, expect, it, setSystemTime, spyOn } from 'bun:test';
import { format } from 'node:util';
import { Logger, type LoggerOptions } from './logger.js';

type Method = 'log' | 'warn' | 'error';

const originalProcess = globalThis.process;
const globals = globalThis as Record<string, unknown>;

let calls: { method: Method; args: unknown[] }[];
let spies: { mockRestore(): void }[];

beforeEach(() => {
  calls = [];
  spies = (['log', 'warn', 'error'] as const).map((method) =>
    spyOn(console, method).mockImplementation((...args: unknown[]) => {
      calls.push({ method, args });
    }),
  );
  useServer();
});

afterEach(() => {
  globals.process = originalProcess;
  Reflect.deleteProperty(globals, 'window');
  Reflect.deleteProperty(globals, 'Deno');
  for (const spy of spies) spy.mockRestore();
  setSystemTime();
});

/** Makes the logger run on a server whose output is piped, unless `overrides` says otherwise. */
function useServer(overrides: object = {}) {
  globals.process = { versions: { node: '24.0.0' }, env: {}, stdout: {}, stderr: {}, ...overrides };
}

function useBrowser() {
  globals.process = undefined;
}

const terminal = (depth: number) => ({ isTTY: true, getColorDepth: () => depth });

/** The lines a terminal shows. */
function printed(): string[] {
  globals.process = originalProcess;
  return calls.map(({ args }) => format(...args));
}

describe('levels', () => {
  it('sends each level to its console method', () => {
    new Logger('[app]', { debug: true }).info('a').warn('b').error('c').debug('d');

    expect(calls.map(({ method }) => method)).toEqual(['log', 'warn', 'error', 'log']);
    expect(printed()).toEqual(['[app] a', '[app] b', '[app] c', '[app] d']);
  });

  it.each<[LoggerOptions, string[]]>([
    [{}, ['info', 'timer', 'warn', 'error']],
    [{ debug: true }, ['debug', 'info', 'timer', 'warn', 'error']],
    [{ level: 'DEBUG' }, ['debug', 'info', 'timer', 'warn', 'error']],
    [{ level: 'WARN' }, ['warn', 'error']],
    [{ level: 'WARN', debug: false }, ['warn', 'error']],
    [{ level: 'WARN', debug: true }, ['debug', 'info', 'timer', 'warn', 'error']],
    [{ level: 'ERROR' }, ['error']],
    [{ level: 'SILENT' }, []],
  ])('%j prints only severe enough messages', (options, expected) => {
    const logger = new Logger('', options);
    logger.debug('debug').info('info').time('timer').timeEnd('timer').warn('warn').error('error');

    expect(printed().map((line) => line.split(':')[0])).toEqual(expected);
    expect(logger.isDebugEnabled()).toBe(expected.includes('debug'));
  });

  it('rejects an unknown level', () => {
    expect(() => new Logger('[app]', { level: 'warn' as 'WARN' })).toThrow('Invalid log level "warn".');
  });

  it('prints the level name when asked', () => {
    new Logger('[app]', { levelLabel: true }).warn('disk almost full');
    expect(printed()).toEqual(['[app] WARN disk almost full']);
  });
});

describe('content', () => {
  it('prints percent signs in the prefix and in messages as they are', () => {
    new Logger('[100%s]').info('50%s of %d', { a: 1 }, 'x%o');
    expect(printed()).toEqual(['[100%s] 50%s of %d { a: 1 } x%o']);
  });

  it('prints the cause and properties of an error', () => {
    const error = Object.assign(new Error('outer', { cause: new Error('inner') }), { code: 'E_DISK' });
    new Logger('[app]').error('Failed:', error);

    const [line] = printed();
    expect(line).toStartWith('[app] Failed: ');
    expect(line).toContain('outer');
    expect(line).toContain('inner');
    expect(line).toContain('E_DISK');
  });

  it.each<[LoggerOptions, string]>([
    [{}, '[00:05:09] [app] up'],
    [{ timestampFormat: 'short' }, '[01/02, 00:05:09] [app] up'],
    [{ timestampFormat: 'full' }, '[01/02/2024, 00:05:09] [app] up'],
    [{ timestampFormat: 'full', locale: 'de-DE' }, '[02.01.2024, 00:05:09] [app] up'],
  ])('starts the line with a timestamp for %j', (options, expected) => {
    setSystemTime(new Date(2024, 0, 2, 0, 5, 9));
    new Logger('[app]', { timestamp: true, ...options }).info('up');
    expect(printed()).toEqual([expected]);
  });
});

describe('terminal colors', () => {
  it('colors text and leaves other values to the console', () => {
    useServer({ stdout: terminal(4) });
    new Logger('[app]').info('count', { a: 1 }, 'after');
    expect(printed()).toEqual(['\x1b[32m[app] count \x1b[0m{ a: 1 }\x1b[32m after\x1b[0m']);
  });

  it.each<[string, object, boolean | undefined, string]>([
    ['a pipe', {}, undefined, '[app] hi'],
    ['a terminal without color', { stdout: terminal(1) }, undefined, '[app] hi'],
    ['a pipe with FORCE_COLOR', { env: { FORCE_COLOR: '1' } }, undefined, '\x1b[33m[app] hi\x1b[0m'],
    ['a pipe with FORCE_COLOR=true', { env: { FORCE_COLOR: 'true' } }, undefined, '\x1b[33m[app] hi\x1b[0m'],
    ['a pipe with FORCE_COLOR=2', { env: { FORCE_COLOR: '2' } }, undefined, '\x1b[38;5;208m[app] hi\x1b[0m'],
    ['a pipe with FORCE_COLOR=3', { env: { FORCE_COLOR: '3' } }, undefined, '\x1b[38;2;255;136;0m[app] hi\x1b[0m'],
    ['a pipe with FORCE_COLOR=0', { env: { FORCE_COLOR: '0' } }, undefined, '[app] hi'],
    ['a pipe with color: true', {}, true, '\x1b[33m[app] hi\x1b[0m'],
    ['color: true with NO_COLOR', { env: { NO_COLOR: '1' } }, true, '\x1b[33m[app] hi\x1b[0m'],
    ['a terminal that reports no depth', { stdout: { isTTY: true } }, undefined, '\x1b[33m[app] hi\x1b[0m'],
    ['a terminal with color: false', { stdout: terminal(24) }, false, '[app] hi'],
  ])('decides for %s', (_, server, color, expected) => {
    useServer(server);
    new Logger('[app]', { color, colors: { INFO: '#ff8800' } }).info('hi');
    expect(printed()).toEqual([expected]);
  });

  it("passes the environment to the terminal's own detection", () => {
    const stdout = { isTTY: true, getColorDepth: (env: Record<string, string>) => (env.NO_COLOR ? 1 : 24) };
    useServer({ stdout, env: { NO_COLOR: '1' } });
    new Logger('[app]').info('hi');
    expect(printed()).toEqual(['[app] hi']);
  });

  it('reads only the variables Deno allows without permission', () => {
    globals.Deno = {};
    const env = {
      NO_COLOR: '1',
      get NODE_DISABLE_COLORS(): string {
        throw new Error('NotCapable');
      },
    };
    const stdout = {
      isTTY: true,
      getColorDepth: (vars: Record<string, string>) => (vars.NODE_DISABLE_COLORS || vars.NO_COLOR ? 1 : 24),
    };
    useServer({ stdout, env });
    new Logger('[app]').info('hi');
    expect(printed()).toEqual(['[app] hi']);
  });

  it('decides separately for stdout and stderr', () => {
    useServer({ stdout: terminal(4) });
    new Logger('[app]').info('a').warn('b').error('c');
    expect(printed()).toEqual(['\x1b[32m[app] a\x1b[0m', '[app] b', '[app] c']);
  });

  it('keeps terminal output on a server with a DOM shim', () => {
    globals.window = {};
    useServer({ stdout: terminal(4) });
    new Logger('[app]').info('hi');
    expect(printed()).toEqual(['\x1b[32m[app] hi\x1b[0m']);
  });

  it('keeps the default of a level whose color is undefined', () => {
    useServer({ stdout: terminal(4) });
    new Logger('[app]', { colors: { INFO: undefined, WARN: 'blue' } }).info('hi');
    expect(printed()).toEqual(['\x1b[32m[app] hi\x1b[0m']);
  });

  it('rejects a color it cannot render everywhere', () => {
    const colors = { INFO: '\x1b[32m' } as unknown as LoggerOptions['colors'];
    expect(() => new Logger('[app]', { colors })).toThrow('Invalid log color');
  });
});

describe('browser console', () => {
  beforeEach(useBrowser);

  it('styles text with CSS and passes values untouched, numbers included', () => {
    const value = { a: 1 };
    new Logger('[app]', { colors: { INFO: { color: '#f80', bold: true } } }).info('ratio', 0.75, value, null);
    expect(calls[0].args).toEqual([
      '%c%s %s %o %o %o',
      'color:#ff8800;font-weight:bold',
      '[app]',
      'ratio',
      0.75,
      value,
      null,
    ]);
    expect(calls[0].args[5]).toBe(value);
  });

  it('has no style when color is false', () => {
    new Logger('[app]', { color: false }).info('hi', 1);
    expect(calls[0].args).toEqual(['%s %s %o', '[app]', 'hi', 1]);
  });

  it("uses CSS in an Electron renderer that has Node's process", () => {
    useServer({ type: 'renderer' });
    new Logger('[app]').info('hi');
    expect(calls[0].args[0]).toBe('%c%s %s');
  });
});

describe('timers', () => {
  let now: number;

  beforeEach(() => {
    now = 0;
    spies.push(spyOn(performance, 'now').mockImplementation(() => now));
  });

  it('measures overlapping timers separately', () => {
    const logger = new Logger('[app]');
    logger.time('outer');
    now = 10;
    logger.time('inner');
    now = 12.5;
    logger.timeEnd('inner');
    now = 100;
    logger.timeEnd('outer');
    expect(printed()).toEqual(['[app] inner: 2.50ms', '[app] outer: 100.00ms']);
  });

  it('logs the start when verbose', () => {
    new Logger('[app]', { verboseTimer: true }).time('build').timeEnd('build');
    expect(printed()).toEqual(['[app] build: start', '[app] build: 0.00ms']);
  });

  it('gives timers the timestamp and the method of their level', () => {
    setSystemTime(new Date(2024, 0, 2, 15, 30, 45));
    new Logger('[app]', { timestamp: true }).time('build').timeEnd('build', 'ERROR');
    expect(calls[0].method).toBe('error');
    expect(printed()).toEqual(['[15:30:45] [app] build: 0.00ms']);
  });

  it('warns once a timer has ended or never started', () => {
    new Logger('[app]').time('build').timeEnd('build').timeEnd('build');
    expect(calls.map(({ method }) => method)).toEqual(['log', 'warn']);
    expect(printed()[1]).toBe("[app] Timer 'build' does not exist");
  });

  it('runs debug timers only when debug messages are enabled', () => {
    new Logger('[off]').debugTime('build').debugTimeEnd('build');
    new Logger('[on]', { debug: true }).debugTime('build').debugTimeEnd('build');
    expect(printed()).toEqual(['[on] build: 0.00ms']);
  });
});
