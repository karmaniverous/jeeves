/**
 * `composeContent`'s options (Zod schema and derived type) and its logger.
 *
 * @module
 */

import { z } from 'zod';

/**
 * Where `composeContent` logs: the global root it uses (`info`), a part
 * going missing or coming back (`warn`, or `info` for a fallback).
 * Pino-compatible, so a Fastify `app.log` fits; defaults to `console`.
 */
export interface ContentLogger {
  /** Logs expected events (the global root used, a fallback used). */
  info: (message: string) => void;
  /** Logs faults (a part left out, a path rejected, a file too large). */
  warn: (message: string) => void;
}

const loggerSchema = z.custom<ContentLogger>(
  (value) =>
    typeof (value as { info?: unknown } | null)?.info === 'function' &&
    typeof (value as { warn?: unknown } | null)?.warn === 'function',
  'logger needs info and warn functions',
);

/** Options schema for `composeContent` (internal). */
export const composeContentOptionsSchema = z
  .object({
    /**
     * `'runtime'` (services, prompt context: global installs first, fresh,
     * a missing part follows its `onMissing`) or `'build'` (plugin builds:
     * local dependencies only, a missing part fails without a fallback).
     */
    context: z.enum(['runtime', 'build']),
    /**
     * The evaluating package's location: `import.meta.url` (a `file:` URL)
     * or a path. Local packages are looked up from it; a relative
     * `fileSource` path resolves against the root of the package it lies in.
     */
    from: z.string().min(1),
    /**
     * Global `node_modules` to look in first at runtime, as the only global
     * candidate (no Node prefix, no `npm root -g`); overrides
     * `JEEVES_GLOBAL_ROOT`.
     */
    globalRoot: z.string().min(1).optional(),
    /** Where to log (default `console`). */
    logger: loggerSchema.optional(),
  })
  .strict();

/**
 * Options for `composeContent`: context, `from`, `globalRoot`, `logger`.
 *
 * @interface
 */
export type ComposeContentOptions = z.infer<typeof composeContentOptionsSchema>;
