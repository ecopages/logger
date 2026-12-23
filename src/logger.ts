import { type LogColor, type LogStyle, parseStyle } from './colors.js';
import { getStreamColorDepth, getTerminalProcess } from './environment.js';
import { renderForBrowser, renderForTerminal } from './render.js';

export type { LogColor, LogStyle };

export type LevelType = 'INFO' | 'ERROR' | 'WARN' | 'DEBUG' | 'TIMER';

/** The least severe level a logger prints. `SILENT` prints nothing. */
export type MinimumLevel = Exclude<LevelType, 'TIMER'> | 'SILENT';

/** The color or style of each level. */
export type ColorConfig = Record<LevelType, LogColor | LogStyle>;

type TimestampFormat = 'full' | 'time' | 'short';

export interface LoggerOptions {
  /**
   * Prints debug messages, whatever `level` says.
   */
  debug?: boolean;
  /**
   * The least severe level to print. Timers count as `INFO`.
   * Defaults to 'INFO'.
   */
  level?: MinimumLevel;
  /**
   * Turns the logger's own colors on or off, whatever the environment says.
   * The console still decides whether to highlight objects and numbers.
   * By default a terminal decides, along with the `NO_COLOR` and `FORCE_COLOR` variables, and browsers use colors.
   */
  color?: boolean;
  /**
   * The color or style of each level, in place of its default.
   * The same value works in browsers and in terminals.
   */
  colors?: Partial<ColorConfig>;
  /**
   * Adds the level's name after the prefix, so severity is readable without color.
   */
  levelLabel?: boolean;
  /**
   * Adds a timestamp before the prefix.
   */
  timestamp?: boolean;
  /**
   * Format of the timestamp.
   * - 'full' = date + time
   * - 'time' = time only (default)
   * - 'short' = date without the year + time
   */
  timestampFormat?: TimestampFormat;
  /**
   * Locale of the timestamp. Defaults to 'en-US', so output does not depend on the machine.
   */
  locale?: string | string[];
  /**
   * Also logs when a timer starts.
   */
  verboseTimer?: boolean;
}

const DEFAULT_COLORS: ColorConfig = {
  INFO: 'green',
  ERROR: 'red',
  WARN: 'yellow',
  DEBUG: 'cyan',
  TIMER: 'magenta',
};

const SEVERITY: Record<LevelType | MinimumLevel, number> = {
  DEBUG: 0,
  TIMER: 1,
  INFO: 1,
  WARN: 2,
  ERROR: 3,
  SILENT: 4,
};

const TIME_FIELDS: Intl.DateTimeFormatOptions = {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
};

const TIMESTAMP_FIELDS: Record<TimestampFormat, Intl.DateTimeFormatOptions> = {
  full: { year: 'numeric', month: '2-digit', day: '2-digit', ...TIME_FIELDS },
  short: { month: '2-digit', day: '2-digit', ...TIME_FIELDS },
  time: TIME_FIELDS,
};

/**
 * Logs prefixed messages at different levels, to a terminal or to a browser console.
 */
export class Logger {
  private readonly prefix: string;
  private readonly minimumSeverity: number;
  private readonly color?: boolean;
  private readonly styles: Record<LevelType, LogStyle>;
  private readonly levelLabel: boolean;
  private readonly timestamp?: Intl.DateTimeFormat;
  private readonly verboseTimer: boolean;
  private readonly timers: Map<string, number> = new Map();

  /**
   * @param prefix The text to start each message with.
   * @throws {TypeError} When `level` or a color in `colors` is not valid.
   */
  constructor(prefix: string, options: LoggerOptions = {}) {
    const { debug = false, level = 'INFO', colors = {} } = options;
    if (typeof SEVERITY[level] !== 'number') {
      throw new TypeError(`Invalid log level ${JSON.stringify(level)}.`);
    }

    const styleOf = (type: LevelType) => parseStyle(colors[type] ?? DEFAULT_COLORS[type]);

    this.prefix = prefix;
    this.minimumSeverity = SEVERITY[debug ? 'DEBUG' : level];
    this.color = options.color;
    this.styles = {
      INFO: styleOf('INFO'),
      ERROR: styleOf('ERROR'),
      WARN: styleOf('WARN'),
      DEBUG: styleOf('DEBUG'),
      TIMER: styleOf('TIMER'),
    };
    this.levelLabel = options.levelLabel ?? false;
    this.verboseTimer = options.verboseTimer ?? false;
    if (options.timestamp) {
      this.timestamp = new Intl.DateTimeFormat(
        options.locale ?? 'en-US',
        TIMESTAMP_FIELDS[options.timestampFormat ?? 'time'],
      );
    }
  }

  /**
   * Logs an informational message.
   */
  info(...args: unknown[]): this {
    return this.write('INFO', args);
  }

  /**
   * Logs a warning, with `console.warn`.
   */
  warn(...args: unknown[]): this {
    return this.write('WARN', args);
  }

  /**
   * Logs an error, with `console.error`.
   * Pass the `Error` itself, not its message, to print its stack, cause and properties.
   */
  error(...args: unknown[]): this {
    return this.write('ERROR', args);
  }

  /**
   * Logs a debug message, when debug messages are enabled.
   */
  debug(...args: unknown[]): this {
    return this.write('DEBUG', args);
  }

  /**
   * Checks if debug messages are printed.
   */
  isDebugEnabled(): boolean {
    return this.isEnabled('DEBUG');
  }

  /**
   * Starts a timer.
   * @param label The name to end the timer with.
   * @param level The level to log the timer at.
   */
  time(label: string, level: LevelType = 'TIMER'): this {
    this.timers.set(label, performance.now());
    return this.verboseTimer ? this.write(level, [`${label}: start`]) : this;
  }

  /**
   * Ends a timer and logs its duration, or a warning when no timer has this label.
   * @param label The name the timer was started with.
   * @param level The level to log the timer at.
   */
  timeEnd(label: string, level: LevelType = 'TIMER'): this {
    const startTime = this.timers.get(label);
    if (startTime === undefined) return this.warn(`Timer '${label}' does not exist`);

    this.timers.delete(label);
    return this.write(level, [`${label}: ${(performance.now() - startTime).toFixed(2)}ms`]);
  }

  /**
   * Starts a timer, when debug messages are enabled.
   */
  debugTime(label: string): this {
    return this.isDebugEnabled() ? this.time(label, 'DEBUG') : this;
  }

  /**
   * Ends a timer started with `debugTime` and logs its duration, when debug messages are enabled.
   */
  debugTimeEnd(label: string): this {
    return this.isDebugEnabled() ? this.timeEnd(label, 'DEBUG') : this;
  }

  private isEnabled(level: LevelType): boolean {
    return SEVERITY[level] >= this.minimumSeverity;
  }

  private write(level: LevelType, args: unknown[]): this {
    if (!this.isEnabled(level)) return this;

    const timestamp = this.timestamp && `[${this.timestamp.format(new Date())}]`;
    const head = [timestamp, this.prefix, this.levelLabel && level].filter(Boolean);
    const output = this.render(level, [...head, ...args]);

    if (level === 'ERROR') console.error(...output);
    else if (level === 'WARN') console.warn(...output);
    else console.log(...output);
    return this;
  }

  private render(level: LevelType, parts: unknown[]): unknown[] {
    const style = this.styles[level];
    const terminal = getTerminalProcess();
    if (!terminal) return renderForBrowser(parts, this.color === false ? undefined : style);

    const stream = level === 'ERROR' || level === 'WARN' ? terminal.stderr : terminal.stdout;
    return renderForTerminal(parts, style, getStreamColorDepth(terminal, stream, this.color));
  }
}
