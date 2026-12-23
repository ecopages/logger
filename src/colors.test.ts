import { describe, expect, it } from 'bun:test';
import { type LogColor, parseStyle, toAnsi, toCss } from './colors.js';

describe('parseStyle', () => {
  it.each(['\x1b[32m', 'color: purple', 'purple', '#12345', '#ggg', 'toString', ''])('rejects %j', (color) => {
    expect(() => parseStyle(color as LogColor)).toThrow(TypeError);
    expect(() => parseStyle({ background: color as LogColor })).toThrow(TypeError);
  });
});

describe('toAnsi', () => {
  it('reduces a hex color to what the terminal supports', () => {
    expect(toAnsi({ color: '#ff8800' }, 24)).toBe('\x1b[38;2;255;136;0m');
    expect(toAnsi({ color: '#ff8800' }, 8)).toBe('\x1b[38;5;208m');
    expect(toAnsi({ color: '#2f3072' }, 8)).toBe('\x1b[38;5;23m');
    expect(toAnsi({ color: '#ff8800' }, 4)).toBe('\x1b[33m');
    expect(toAnsi({ color: '#ff8800' }, 1)).toBe('');
  });

  it.each([
    ['#8b0000', 31],
    ['#000080', 34],
    ['#800080', 35],
    ['#111111', 30],
    ['#888888', 90],
    ['#eeeeee', 37],
  ] as const)('keeps the hue of %s in a 16-color terminal', (color, sgr) => {
    expect(toAnsi({ color }, 4)).toBe(`\x1b[${sgr}m`);
  });

  it("keeps a named color in the terminal's own theme at any depth", () => {
    expect(toAnsi({ color: 'red' }, 4)).toBe('\x1b[31m');
    expect(toAnsi({ color: 'red' }, 24)).toBe('\x1b[31m');
  });

  it('combines text styles with a background', () => {
    expect(toAnsi({ color: 'white', background: 'red', bold: true, dim: true, italic: true, underline: true }, 4)).toBe(
      '\x1b[1;2;3;4;37;41m',
    );
    expect(toAnsi({ background: '#f80' }, 24)).toBe('\x1b[48;2;255;136;0m');
  });

  it('has nothing to turn on for an empty style', () => {
    expect(toAnsi({}, 24)).toBe('');
  });
});

describe('toCss', () => {
  it('writes every part of a style', () => {
    expect(toCss({ color: '#ff8800', background: 'black', bold: true, italic: true, underline: true })).toBe(
      'color:#ff8800;background:#000000;font-weight:bold;font-style:italic;text-decoration:underline',
    );
  });

  it('dims with a translucent color, also from a short hex value or no color', () => {
    expect(toCss({ color: '#f80', dim: true })).toBe('color:#ff880099');
    expect(toCss({ dim: true })).toMatch(/^color:#[\da-f]{6}99$/);
  });

  it.each(['red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'gray'] as const)(
    'keeps %s readable on a light and on a dark console',
    (name) => {
      const hex = toCss({ color: name }).slice('color:'.length);
      expect(contrast(hex, '#ffffff')).toBeGreaterThan(3.5);
      expect(contrast(hex, '#282828')).toBeGreaterThan(3.5);
    },
  );
});

/** WCAG contrast ratio of two `#rrggbb` colors. */
function contrast(first: string, second: string): number {
  const [light, dark] = [first, second].map(luminance).sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
