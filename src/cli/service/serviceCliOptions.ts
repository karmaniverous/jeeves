/**
 * `createServiceCli`'s options: Zod schema, derived types and validation
 * (`TypeError` naming the field). `catalog` routes `status`, `config` and
 * `config apply` through the catalog client; `apiKey` lets a component keep
 * its own key flag, variable, key sources and refusal hint (spec 5.16, Q25c).
 *
 * @module
 */

import { Option } from '@commander-js/extra-typings';
import { z } from 'zod';

import { isCatalog } from '../../catalog/isCatalog.js';
import type { Catalog } from '../../catalog/types.js';

/**
 * Finds the key when neither the flag nor the variable gives one, e.g. by
 * reading a config file named by an extra option.
 *
 * @param opts - The running command's options (extra options included).
 * @returns The key, or `undefined` (or `''`) for none.
 */
export type ApiKeyResolver = (
  opts: Record<string, unknown>,
) => string | undefined | Promise<string | undefined>;

/**
 * Text printed on stderr after a 401 or 403 from a command that takes the
 * key (never from one whose entry declares no key scheme, such as `status`
 * with `auth: 'none'`).
 *
 * @param status - The refusal's HTTP status.
 * @param context - `keySent`: whether the call carried a key (so a hint
 *   can say "provide a key" or "the key was refused").
 * @returns The hint, or `undefined` for none.
 */
export type ApiKeyHint = (
  status: 401 | 403,
  context: { keySent: boolean },
) => string | undefined;

/** Whether `flags` are commander flags of an option that takes a value. */
function takesValue(flags: string): boolean {
  try {
    const option = new Option(flags);
    return option.required && option.long !== undefined && !option.negate;
  } catch {
    return false;
  }
}

const isFunction = (v: unknown): boolean => typeof v === 'function';

/** Schema of `ServiceCliOptions.apiKey`. */
const apiKeyOptionsSchema = z
  .object({
    /**
     * The key option's commander flags (default `--api-key <key>`), e.g.
     * `--key <key>`; the option must take a value.
     */
    flags: z
      .string()
      .refine(takesValue, {
        error: 'must be commander flags of a long option with a value',
      })
      .optional(),
    /**
     * The variable the key falls back to (default `JEEVES_<NAME>_API_KEY`),
     * e.g. `JEEVES_SERVER_KEY`.
     */
    envVar: z
      .string()
      .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, {
        error: 'must be an environment variable name',
      })
      .optional(),
    /** Extra options added to each command that takes the key. */
    options: z
      .array(
        z.custom<Option>(
          (v) =>
            typeof (v as { flags?: unknown } | null)?.flags === 'string' &&
            isFunction((v as { attributeName?: unknown }).attributeName),
          { error: 'must be commander Option objects' },
        ),
      )
      .readonly()
      .optional(),
    /**
     * Called (sync or async) only when the flag and the variable give no
     * key; returns the key or `undefined`.
     */
    resolve: z
      .custom<ApiKeyResolver>(isFunction, { error: 'must be a function' })
      .optional(),
    /**
     * Text printed on stderr after a 401 or 403 failure of a command that
     * takes the key.
     */
    hint: z
      .custom<ApiKeyHint>(isFunction, { error: 'must be a function' })
      .optional(),
  })
  .strict();

/** Schema of {@link ServiceCliOptions}. */
const serviceCliOptionsSchema = z
  .object({
    /**
     * The component's catalog, with the standard entries (`status`,
     * `config`, `configApply`). With it, `status`, `config` and
     * `config apply` call the service through its catalog client, and each
     * command whose own entry declares a `bearer`, `header` or `query`
     * scheme takes `--api-key <key>`, falling back to
     * `JEEVES_<NAME>_API_KEY`. Without it, requests are bare JSON over HTTP.
     */
    catalog: z
      .custom<Catalog>(isCatalog, { error: 'must come from defineCatalog' })
      .optional(),
    /**
     * How the keyed commands take their key (needs `catalog`): the flag,
     * the variable, extra options with a `resolve` fallback, and a hint
     * after a 401 or 403. Precedence: flag, then variable, then `resolve`.
     */
    apiKey: apiKeyOptionsSchema.optional(),
  })
  .strict()
  .refine((o) => o.apiKey === undefined || o.catalog !== undefined, {
    error: 'needs catalog',
    path: ['apiKey'],
  });

/**
 * `createServiceCli`'s options: `catalog` and `apiKey`.
 *
 * @interface
 */
export type ServiceCliOptions = z.input<typeof serviceCliOptionsSchema>;

/**
 * {@link ServiceCliOptions}' `apiKey`: `flags`, `envVar`, `options`,
 * `resolve` and `hint`.
 *
 * @interface
 */
export type ServiceCliApiKeyOptions = z.input<typeof apiKeyOptionsSchema>;

/**
 * Validate `createServiceCli`'s options.
 *
 * @param options - The options as given.
 * @returns The parsed options.
 * @throws TypeError naming the invalid field.
 */
export function parseServiceCliOptions(
  options: ServiceCliOptions,
): ServiceCliOptions {
  const parsed = serviceCliOptionsSchema.safeParse(options);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  throw new TypeError(
    `createServiceCli: ${issue.path.join('.') || '(options)'} ${issue.message}`,
  );
}
