---
"@ecopages/logger": minor
---

Rework colors and output.

**Breaking:** `colors` takes portable values that work in browsers and terminals alike: a color name, a hex value, or a style such as `{ color: "red", bold: true }`. Raw ANSI codes and CSS declarations now throw. Replace `"\x1b[35m"` or `"color: purple"` with `"magenta"` or `"#800080"`.

**Breaking:** without a `color` option, output that is not a terminal has no color, and `NO_COLOR` and `FORCE_COLOR` are respected. Pass `color: true` to always use color.

- Add `level` to set the least severe level printed, including `SILENT`. `debug: true` wins over it.
- Add `levelLabel` to print the level's name.
- Print an error's cause, sub-errors and properties from `logger.error`, in the runtime's own format.
- Keep the decimals of numbers in browser consoles.
- Print `%` in prefixes and messages as it is.
- Keep a line's color after an object or a number, and drop the trailing space.
- Choose readable default colors for light and dark browser consoles.
- Detect web workers, and servers with a DOM shim, correctly.
- Apply timestamps and log methods to timers, and make timer methods chainable.
- Accept any value in every log method.
- Hide timers logged at `DEBUG` unless debug messages are enabled.
- Start the warning about an unknown timer with the prefix.
- Add an `exports` map, which blocks imports of files inside the package.
- Remove the `typescript` peer dependency.
