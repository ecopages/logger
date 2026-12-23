import { type LogStyle, toAnsi, toCss } from './colors.js';
import type { ColorDepth } from './environment.js';

const ANSI_RESET = '\x1b[0m';

/*
 * Both renderers give every part its own specifier and keep styling in the format string. Text is then never read as a
 * format, and values reach the console untouched, with its own highlighting, inspection and error output.
 */

/** Returns the console arguments that print `parts` in a terminal. The style covers text and skips other values. */
export function renderForTerminal(parts: unknown[], style: LogStyle, depth: ColorDepth): unknown[] {
  const open = toAnsi(style, depth);
  const close = open && ANSI_RESET;
  return [`${open}${toFormat(parts, `${close}%O${open}`)}${close}`, ...parts];
}

/** Returns the console arguments that print `parts` in a browser console, unstyled when there is no `style`. */
export function renderForBrowser(parts: unknown[], style?: LogStyle): unknown[] {
  const format = toFormat(parts, '%o');
  return style ? [`%c${format}`, toCss(style), ...parts] : [format, ...parts];
}

function toFormat(parts: unknown[], valueFormat: string): string {
  return parts.map((part) => (typeof part === 'string' ? '%s' : valueFormat)).join(' ');
}
