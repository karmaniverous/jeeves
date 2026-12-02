/**
 * Factory for a framework-agnostic config apply HTTP handler.
 *
 * @remarks
 * Derives the config file path from the descriptor, deep-merges the patch
 * into the raw file contents (or replaces them), validates the merged object
 * against the descriptor's Zod schema, writes the merged object atomically
 * with the file's existing mode, and calls the optional `onConfigApply`
 * callback.
 *
 * The schema's parsed output is never written: keys the schema doesn't know
 * are kept and defaults are not materialized in the file.
 *
 * A failure's response, or the warning when `onConfigApply` throws, carries
 * a caller-facing message (and code) only; the config file path and the
 * underlying error are logged (spec 5d.2).
 *
 * With a `redact` option the response's config is redacted, and a patch
 * that writes the marker back at a redacted path is refused (400).
 *
 * @module
 */

import { join } from 'node:path';

import { formatIssues } from '../catalog/formatIssues.js';
import type { JeevesComponentDescriptor } from '../component/descriptor.js';
import { getComponentConfigDir, getComponentConfigPath } from '../init.js';
import {
  deepMerge,
  type RawConfigFile,
  readRawConfigFile,
  writeRawConfigFile,
} from './configFile.js';
import { errorBody } from './errorBody.js';
import { consoleHandlerLogger, type HandlerLogger } from './handlerLogger.js';
import {
  markerWriteBackPaths,
  parseRedactOptions,
  type RedactConfigOptions,
  redactForResponse,
} from './redactConfig.js';

/** Code of the 400 sent when the merged config fails the schema. */
export const JEEVES_CONFIG_INVALID = 'JEEVES_CONFIG_INVALID';

/**
 * Code of the 400 sent when, with a `redact` option, a patch carries the
 * marker at a redacted path; nothing is written.
 */
export const JEEVES_CONFIG_REDACTED_WRITE = 'JEEVES_CONFIG_REDACTED_WRITE';

/**
 * Options of {@link createConfigApplyHandler}.
 *
 * @interface
 */
export interface ConfigApplyHandlerOptions {
  /**
   * Redact the response's config, and refuse a patch that writes the
   * marker back at a redacted path. Consumer slices' `$secrets` fields are
   * redacted in the response, and the default marker refused there, with or
   * without it.
   */
  redact?: RedactConfigOptions;
}

/**
 * Code of the 500 sent when the existing config file can't be read (or isn't
 * a JSON object); the file is left untouched. The path and the underlying
 * error are logged, never sent.
 */
export const JEEVES_CONFIG_READ_FAILED = 'JEEVES_CONFIG_READ_FAILED';

/**
 * Code of the 500 sent when the merged config can't be written; the file is
 * unchanged (the write is atomic). The path and the underlying error are
 * logged, never sent.
 */
export const JEEVES_CONFIG_WRITE_FAILED = 'JEEVES_CONFIG_WRITE_FAILED';

/** Caller-facing message of the {@link JEEVES_CONFIG_READ_FAILED} 500. */
const READ_FAILED_MESSAGE = 'The config file could not be read.';

/** Caller-facing message of the {@link JEEVES_CONFIG_WRITE_FAILED} 500. */
const WRITE_FAILED_MESSAGE = 'The config file could not be written.';

/** The success reply's `warning` when `onConfigApply` throws. */
const APPLY_FAILED_WARNING = 'The config was written but could not be applied.';

/** Request shape for the config apply handler. */
export interface ConfigApplyRequest {
  /** Config patch to apply (deep-merged with existing config). */
  patch: Record<string, unknown>;
  /** When true, replace the entire config instead of merging. */
  replace?: boolean;
}

/** Result shape returned by the config apply handler. */
export interface ConfigApplyResult {
  /** HTTP status code. */
  status: number;
  /** Response body. */
  body: unknown;
}

/**
 * Config apply handler function signature.
 *
 * @param request - The patch and `replace` flag.
 * @param logger - Where a failure's path and underlying error are logged
 *   (e.g. the Fastify request's `log`); default `console.error`.
 *   `standardHandlers` passes its `logger` option, else `request.log`.
 */
export type ConfigApplyHandler = (
  request: ConfigApplyRequest,
  logger?: HandlerLogger,
) => Promise<ConfigApplyResult>;

/**
 * Create a framework-agnostic config apply handler.
 *
 * @remarks
 * The handler:
 * 1. Reads the raw config from `{configRoot}/jeeves-{name}/{configFileName}`
 *    (an unreadable file fails with 500 and is left untouched)
 * 2. Deep-merges the patch into it (or replaces it if `replace: true`)
 * 3. Validates the merged object against `descriptor.configSchema`
 * 4. Writes the merged object (not the schema's parsed output) atomically,
 *    keeping the existing file mode (0600 for a new file)
 * 5. Calls `descriptor.onConfigApply` with the validated (parsed) config;
 *    if it throws, the reply is still 200 (the file is written) with
 *    `warning`: "The config was written but could not be applied."
 *
 * The response `config` is the validated (parsed) config, as before.
 * Failures are Fastify's error body ({@link errorBody}): 400 with code
 * {@link JEEVES_CONFIG_INVALID} and the Zod issues in `message` when the
 * merged config fails the schema; 500 with code
 * {@link JEEVES_CONFIG_READ_FAILED} when the file can't be read (message:
 * "The config file could not be read.") and
 * {@link JEEVES_CONFIG_WRITE_FAILED} when it can't be written (message:
 * "The config file could not be written."). A 500's message and the
 * warning are sent to the caller (spec 5d.1), so they name neither the file
 * nor the underlying error: those are logged to the handler's `logger`
 * (spec 5d.2).
 *
 * The response's `config` is passed through {@link redactConfig}: with
 * `options.redact`, its paths and marker; without it, only consumer slices'
 * `$secrets` fields (so a config with no `consumers` key is sent as before).
 * A patch carrying the marker at a redacted path is refused before anything
 * is validated or written: 400 with code {@link JEEVES_CONFIG_REDACTED_WRITE}
 * naming each such path. With `options.redact`, the redacted paths are its
 * paths and every consumer slice's `$secrets` fields; without it, only the
 * `$secrets` fields, with the default marker (they are redacted on every
 * read, so a read-edit-write round trip would otherwise save the marker).
 *
 * @param descriptor - The component descriptor.
 * @param configPath - Optional explicit config file path. When provided, takes
 *   precedence over registered and derived paths.
 * @param options - `redact`; validated here (`TypeError` when invalid).
 * @returns An async handler returning `{ status, body }`.
 */
export function createConfigApplyHandler(
  descriptor: JeevesComponentDescriptor,
  configPath?: string,
  options: ConfigApplyHandlerOptions = {},
): ConfigApplyHandler {
  const redact =
    options.redact === undefined
      ? undefined
      : parseRedactOptions(options.redact);
  return async (
    request: ConfigApplyRequest,
    logger: HandlerLogger = consoleHandlerLogger,
  ): Promise<ConfigApplyResult> => {
    const { patch, replace } = request;

    // Prefer explicit > registered > derived config path
    const resolvedConfigPath =
      configPath ??
      getComponentConfigPath(descriptor.name) ??
      join(getComponentConfigDir(descriptor.name), descriptor.configFileName);

    // Read the raw config (never the schema-parsed form)
    let existing: RawConfigFile;
    try {
      existing = readRawConfigFile(resolvedConfigPath);
    } catch (err: unknown) {
      logger.error(
        { path: resolvedConfigPath, err },
        'Config apply: the config file could not be read',
      );
      return {
        status: 500,
        body: errorBody(500, READ_FAILED_MESSAGE, JEEVES_CONFIG_READ_FAILED),
      };
    }

    // Merge or replace
    const mergeFn = descriptor.customMerge ?? deepMerge;
    const merged = replace ? { ...patch } : mergeFn(existing.config, patch);

    // Refuse the marker written back at a redacted path (nothing written);
    // without the option, consumer `$secrets` fields still count (Q18).
    const written = markerWriteBackPaths(
      patch,
      [existing.config, merged],
      redact ?? { paths: [] },
    );
    if (written.length > 0) {
      return {
        status: 400,
        body: errorBody(
          400,
          `The patch writes the redaction marker back at: ${written.join(', ')}`,
          JEEVES_CONFIG_REDACTED_WRITE,
        ),
      };
    }

    // Validate against schema
    const schema = descriptor.configSchema;
    const parseResult = schema.safeParse(merged);

    if (!parseResult.success) {
      return {
        status: 400,
        body: errorBody(
          400,
          `Config validation failed: ${formatIssues(parseResult.error.issues)}`,
          JEEVES_CONFIG_INVALID,
        ),
      };
    }

    // Extract validated data (Zod returns unknown from ZodTypeAny)
    const validatedConfig: unknown = parseResult.data;

    // Write the merged raw object, keeping the file mode
    try {
      writeRawConfigFile(resolvedConfigPath, merged, existing.mode);
    } catch (err: unknown) {
      logger.error(
        { path: resolvedConfigPath, err },
        'Config apply: the config file could not be written',
      );
      return {
        status: 500,
        body: errorBody(500, WRITE_FAILED_MESSAGE, JEEVES_CONFIG_WRITE_FAILED),
      };
    }

    // Call onConfigApply callback if defined
    if (descriptor.onConfigApply) {
      try {
        await descriptor.onConfigApply(
          validatedConfig as Record<string, unknown>,
        );
      } catch (err: unknown) {
        logger.error(
          { path: resolvedConfigPath, err },
          'Config apply: the config was written but could not be applied',
        );
        return {
          status: 200,
          body: {
            applied: true,
            warning: APPLY_FAILED_WARNING,
            config: redactForResponse(validatedConfig, redact, [merged]),
          },
        };
      }
    }

    return {
      status: 200,
      body: {
        applied: true,
        config: redactForResponse(validatedConfig, redact, [merged]),
      },
    };
  };
}
