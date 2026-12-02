/**
 * The service CLI's API key on a keyed command: its option (default
 * `--api-key <key>`) and extra options, the key's precedence (flag, then
 * variable, then `resolve`) and the hint after a 401 or 403 (spec 5.11,
 * 5.16 Q25b-c). Reads `process.env`; no other I/O.
 *
 * @module
 */

import { Option } from '@commander-js/extra-typings';

import { CatalogClientError } from '../../catalog/clientError.js';
import type {
  ApiKeyHint,
  ApiKeyResolver,
  ServiceCliApiKeyOptions,
} from './serviceCliOptions.js';

/** Default key option flags. */
const DEFAULT_FLAGS = '--api-key <key>';

/** How a keyed command takes its key, defaults filled in. */
export interface ServiceKey {
  /** The key option's flags. */
  flags: string;
  /** The key option's attribute in `command.opts()`. */
  attribute: string;
  /** The variable the key falls back to. */
  envVar: string;
  /** Extra options for each keyed command. */
  options: readonly Option[];
  /** Last key source. */
  resolve?: ApiKeyResolver;
  /** Text after a 401 or 403. */
  hint?: ApiKeyHint;
}

/**
 * The key's default variable: `JEEVES_<NAME>_API_KEY`, the component name
 * upper-cased with each run of other characters as `_`.
 *
 * @param name - Component name.
 * @returns The variable name.
 */
export const apiKeyEnv = (name: string): string =>
  `JEEVES_${name.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_API_KEY`;

/**
 * Fill in the key's defaults.
 *
 * @param name - Component name (for the default variable).
 * @param options - `ServiceCliOptions.apiKey`, already validated.
 * @returns The key's settings.
 */
export function serviceKey(
  name: string,
  options: ServiceCliApiKeyOptions = {},
): ServiceKey {
  const flags = options.flags ?? DEFAULT_FLAGS;
  return {
    flags,
    attribute: new Option(flags).attributeName(),
    envVar: options.envVar ?? apiKeyEnv(name),
    options: options.options ?? [],
    ...(options.resolve ? { resolve: options.resolve } : {}),
    ...(options.hint ? { hint: options.hint } : {}),
  };
}

/**
 * Add the key option and the extra options to a keyed command.
 *
 * @param command - A command whose entry declares a key scheme.
 * @param key - The key's settings.
 */
export function addKeyOptions(
  command: { addOption: (option: Option) => unknown },
  key: ServiceKey,
): void {
  command.addOption(new Option(key.flags, `API key (default: $${key.envVar})`));
  for (const option of key.options) command.addOption(option);
}

/** Whether a source gave a key: a string with something besides spaces. */
const given = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

/**
 * The key a call sends: the flag, else the variable, else `resolve` (only
 * called when both give nothing). An empty or blank value means none.
 *
 * @param opts - The running command's options.
 * @param key - The key's settings.
 * @returns The key, if any.
 */
export async function resolveKey(
  opts: Record<string, unknown>,
  key: ServiceKey,
): Promise<string | undefined> {
  const flag = opts[key.attribute];
  if (given(flag)) return flag;
  const fromEnv = process.env[key.envVar];
  if (given(fromEnv)) return fromEnv;
  const resolved = await key.resolve?.(opts);
  return given(resolved) ? resolved : undefined;
}

/**
 * The hint for a failure: only a refused call with status 401 or 403, and
 * only when the component gives one.
 *
 * @param err - The thrown error.
 * @param key - The key's settings.
 * @param keySent - Whether the call carried a key.
 * @returns The hint, if any.
 */
export function hintFor(
  err: unknown,
  key: ServiceKey,
  keySent: boolean,
): string | undefined {
  if (!key.hint || !(err instanceof CatalogClientError)) return undefined;
  const { status } = err;
  return status === 401 || status === 403
    ? key.hint(status, { keySent })
    : undefined;
}
