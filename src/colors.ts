import type { ColorDepth } from './environment.js';

/**
 * Terminals draw a named color with the user's own theme, so only its SGR code is fixed. Browser consoles have no such
 * theme: except for black and white, each hex value has the same contrast on a light and on a dark console.
 */
const NAMED_COLORS = {
  black: { sgr: 30, hex: '#000000' },
  red: { sgr: 31, hex: '#e24f4f' },
  green: { sgr: 32, hex: '#159640' },
  yellow: { sgr: 33, hex: '#ac7900' },
  blue: { sgr: 34, hex: '#3e80ea' },
  magenta: { sgr: 35, hex: '#d148c6' },
  cyan: { sgr: 36, hex: '#098fa4' },
  white: { sgr: 37, hex: '#ffffff' },
  gray: { sgr: 90, hex: '#7e828a' },
} as const;

type NamedColor = keyof typeof NAMED_COLORS;

/** A color name, or a `#rgb` or `#rrggbb` value. */
export type LogColor = NamedColor | `#${string}`;

/** How a level looks. It is rendered as ANSI codes in a terminal and as CSS in a browser console. */
export interface LogStyle {
  color?: LogColor;
  background?: LogColor;
  bold?: boolean;
  dim?: boolean;
  italic?: boolean;
  underline?: boolean;
}

const HEX_COLOR = /^#(?:[\da-f]{3}|[\da-f]{6})$/i;
const BACKGROUND_OFFSET = 10;
const DIM_ALPHA = '99';

const isNamedColor = (color: string): color is NamedColor => Object.keys(NAMED_COLORS).includes(color);

/** Returns the style `value` describes, and throws a `TypeError` when one of its colors is not a {@link LogColor}. */
export function parseStyle(value: LogColor | LogStyle): LogStyle {
  const style = typeof value === 'string' ? { color: value } : value;
  for (const color of [style.color, style.background]) {
    if (color !== undefined && !isNamedColor(color) && !HEX_COLOR.test(color)) {
      throw new TypeError(
        `Invalid log color ${JSON.stringify(color)}. Use a hex value such as "#ff8800" or one of: ${Object.keys(NAMED_COLORS).join(', ')}.`,
      );
    }
  }
  return style;
}

/** Returns the escape sequence that turns `style` on, or an empty string when there is nothing to turn on. */
export function toAnsi(style: LogStyle, depth: ColorDepth): string {
  if (depth === 1) return '';
  const codes = [
    style.bold && 1,
    style.dim && 2,
    style.italic && 3,
    style.underline && 4,
    style.color && toSgr(style.color, depth, 0),
    style.background && toSgr(style.background, depth, BACKGROUND_OFFSET),
  ].filter(Boolean);
  return codes.length > 0 ? `\x1b[${codes.join(';')}m` : '';
}

/** Returns `style` as CSS declarations for the console's `%c` specifier. */
export function toCss(style: LogStyle): string {
  // Consoles ignore `opacity`, so dim text is a translucent color.
  const color = style.dim ? toHex(style.color ?? 'gray') + DIM_ALPHA : style.color && toHex(style.color);
  return [
    color && `color:${color}`,
    style.background && `background:${toHex(style.background)}`,
    style.bold && 'font-weight:bold',
    style.italic && 'font-style:italic',
    style.underline && 'text-decoration:underline',
  ]
    .filter(Boolean)
    .join(';');
}

function toHex(color: LogColor): string {
  if (isNamedColor(color)) return NAMED_COLORS[color].hex;
  return color.length === 4 ? color.replace(/[\da-f]/gi, '$&$&') : color;
}

function toRgb(color: LogColor): [number, number, number] {
  const value = Number.parseInt(toHex(color).slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

function toSgr(color: LogColor, depth: ColorDepth, offset: number): string {
  if (isNamedColor(color)) return String(NAMED_COLORS[color].sgr + offset);

  const rgb = toRgb(color);
  if (depth === 24) return `${38 + offset};2;${rgb.join(';')}`;
  if (depth === 8) return `${38 + offset};5;${toPaletteIndex(rgb)}`;
  return String(toBasicSgr(rgb) + offset);
}

/** Maps to the 6x6x6 cube of the 256-color palette, whose channels step through 0, 95, 135, 175, 215 and 255. */
function toPaletteIndex(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((channel) => (channel < 48 ? 0 : channel < 115 ? 1 : Math.floor((channel - 35) / 40)));
  return 16 + 36 * r + 6 * g + b;
}

/** Maps to one of the basic terminal colors by hue, so a dark color stays visible instead of turning black. */
function toBasicSgr(rgb: [number, number, number]): number {
  const max = Math.max(...rgb);
  const min = Math.min(...rgb);
  if (max - min < 48) return NAMED_COLORS[max < 64 ? 'black' : max < 192 ? 'gray' : 'white'].sgr;

  const [r, g, b] = rgb.map((channel) => Number(channel > (max + min) / 2));
  return 30 + r + 2 * g + 4 * b;
}
