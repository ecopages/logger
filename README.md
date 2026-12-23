# @ecopages/logger

A small logger for browsers and servers, with levels, colors, timestamps and timers. It has no dependencies.

## Installation

```bash
npm install @ecopages/logger
# or
yarn add @ecopages/logger
# or
bun add @ecopages/logger
```

## Usage

```ts
import { Logger } from "@ecopages/logger";

// Create a basic logger
const logger = new Logger("[my-app]");

// Log messages at different levels
logger.info("This is an informational message");
logger.warn("This is a warning message");
logger.error("This is an error message");
logger.debug("This is a debug message"); // Only shown if debug is enabled
```

Every log method accepts any value and returns the logger, so calls can be chained.

## Configuration

```ts
const logger = new Logger("[my-app]", {
	level: "WARN",
	timestamp: true,
	timestampFormat: "full",
	colors: { WARN: "#ff8800", ERROR: { color: "white", background: "red" } },
});
```

| Option            | Type                                                    | Default   | Description                                                      |
| ----------------- | ------------------------------------------------------- | --------- | ---------------------------------------------------------------- |
| `debug`           | boolean                                                 | `false`   | Print debug messages, whatever `level` says                      |
| `level`           | "DEBUG" \| "INFO" \| "WARN" \| "ERROR" \| "SILENT"       | `"INFO"`  | Least severe level to print                                      |
| `color`           | boolean                                                 | automatic | Turn colors on or off. See [Colors](#colors)                     |
| `colors`          | Partial<ColorConfig>                                    | -         | Color or style of each level                                     |
| `levelLabel`      | boolean                                                 | `false`   | Print the level's name after the prefix                          |
| `timestamp`       | boolean                                                 | `false`   | Start each line with a timestamp                                 |
| `timestampFormat` | "full" \| "time" \| "short"                             | `"time"`  | Timestamp format                                                 |
| `locale`          | string \| string[]                                      | `"en-US"` | Locale of the timestamp                                          |
| `verboseTimer`    | boolean                                                 | `false`   | Also log when a timer starts                                     |

Timers count as `INFO`.

`debug` wins over `level`, so a quiet logger can be opened up from the environment:

```ts
const logger = new Logger("[my-app]", { level: "WARN", debug: process.env.APP_DEBUG === "true" });
```

### Timestamp formats

- `full`: date and time
- `short`: date without the year, and time
- `time`: time only

## Colors

`colors` takes the same values in browsers and in terminals. The logger renders them as CSS or as ANSI codes.

```ts
const logger = new Logger("[my-app]", {
	colors: {
		INFO: "cyan",
		WARN: "#ff8800",
		ERROR: { color: "white", background: "red", bold: true },
		DEBUG: { color: "gray", italic: true },
	},
});
```

- **Names:** `black`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white` and `gray`. Terminals draw them with the user's theme. In browser consoles all but `black` and `white` are readable on light and dark themes.
- **Hex values:** `#rgb` or `#rrggbb`. A terminal without true color shows a basic color of the same hue, or the closest of its 256.
- **Styles:** an object with any of `color`, `background`, `bold`, `dim`, `italic` and `underline`.

Any other color throws a `TypeError` when the logger is created. The style covers the prefix and text. Objects, numbers and errors keep the console's own highlighting.

### When colors are used

Browser consoles use colors by default. On a server, stdout and stderr are checked separately:

1. The `color` option wins when it is set.
2. Otherwise a terminal uses the colors it supports, and a file or a pipe gets none. `NO_COLOR` turns colors off. `FORCE_COLOR` turns them on, or off when it is `0`, and wins over `NO_COLOR`.

The `color` option covers the logger's own text. The runtime decides whether to highlight objects and numbers, and `NO_COLOR` turns that off too.

Worker threads on a server do not report a terminal. Set `color: true` or `FORCE_COLOR` to get colors there.

Without color, set `levelLabel: true` to keep the severity visible:

```ts
new Logger("[my-app]", { levelLabel: true }).warn("Disk almost full");
// Output: [my-app] WARN Disk almost full
```

## Errors

Pass the error itself, not its message, to print its stack, cause and properties in the runtime's own format:

```ts
try {
	await connect();
} catch (error) {
	logger.error("Connection failed:", error);
}
```

## Timers

```ts
// Start a timer
logger.time("operation");

// ... some operations ...

// End the timer and log its duration
logger.timeEnd("operation");
// Output: [my-app] operation: 123.45ms
```

Ending a timer that was not started logs a warning.

## Debug utilities

```ts
// Check if debug mode is enabled
if (logger.isDebugEnabled()) {
	// Perform debug-only operations
}

// Start a timer only when debug is enabled
logger.debugTime("debug-operation");

// ... some operations ...

// End the debug timer (only logs when debug is enabled)
logger.debugTimeEnd("debug-operation");
```
