/** The bits of color a stream shows, as `tty.WriteStream#getColorDepth` reports them. 1 means no color. */
export type ColorDepth = 1 | 4 | 8 | 24;

interface OutputStream {
  isTTY?: boolean;
  getColorDepth?(env?: Record<string, string | undefined>): number;
}

/** The part of a Node-compatible `process` the logger reads. */
export interface TerminalProcess {
  versions: { node: string };
  env: Record<string, string | undefined>;
  stdout?: OutputStream;
  stderr?: OutputStream;
}

/**
 * Returns the `process` whose terminal the console writes to, or `undefined` when the console is a browser's.
 *
 * It looks for the server runtime rather than for `window`, which web workers lack and DOM shims add to a server.
 */
export function getTerminalProcess(): TerminalProcess | undefined {
  const { process } = globalThis as { process?: Partial<TerminalProcess> & { type?: string } };
  // An Electron renderer or its workers can have Node's `process`, but their console is Chromium's.
  if (!process?.versions?.node || process.type === 'renderer' || process.type === 'worker') return undefined;
  return process as TerminalProcess;
}

/**
 * Returns the color depth to write to `stream` with. An explicit `color` wins over the environment. Without one,
 * `FORCE_COLOR`, `NO_COLOR` and the terminal decide.
 */
export function getStreamColorDepth(
  { env }: TerminalProcess,
  stream: OutputStream | undefined,
  color?: boolean,
): ColorDepth {
  if (color === false) return 1;
  const depth = stream?.isTTY
    ? ((stream.getColorDepth?.(getDetectionEnv(env)) ?? 4) as ColorDepth)
    : getForcedColorDepth(env);
  return color && depth === 1 ? 4 : depth;
}

/**
 * Returns the variables for `getColorDepth` to read. Deno asks for permission to read most of them, and logging must
 * not prompt or throw, so there it gets only the two that Deno always allows.
 */
function getDetectionEnv(env: TerminalProcess['env']): TerminalProcess['env'] {
  return 'Deno' in globalThis ? { FORCE_COLOR: env.FORCE_COLOR, NO_COLOR: env.NO_COLOR, TERM: 'xterm' } : env;
}

/** Reads `FORCE_COLOR` as Node does. A stream that is not a terminal has no `getColorDepth` to ask. */
function getForcedColorDepth({ FORCE_COLOR }: TerminalProcess['env']): ColorDepth {
  switch (FORCE_COLOR) {
    case '':
    case '1':
    case 'true':
      return 4;
    case '2':
      return 8;
    case '3':
      return 24;
    default:
      return 1;
  }
}
