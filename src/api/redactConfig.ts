/**
 * Config redaction: `redactConfig` replaces string values at dot paths
 * (`*` = one segment) and at every consumer slice's `$secrets` fields with a
 * marker; pure, returns a deep copy. Also lists the redacted paths a value
 * carries (for the apply handler's write-back check).
 *
 * @remarks
 * Paths address object keys and array indices alike (`servers.*.key`
 * matches `servers[0].key`). Only string values are replaced. A consumer
 * slice is `config.consumers.<id>`; its `$secrets` (an array of field
 * names) is returned as is, and each named top-level field of the slice is
 * redacted whether or not `paths` names it.
 *
 * @module
 */

import { z } from 'zod';

/** The marker that replaces a redacted value: `'[REDACTED]'`. */
export const REDACTED = '[REDACTED]';

/**
 * A dot path: non-empty segments separated by `.`; `*` stands for any one
 * segment.
 */
const redactPathSchema = z
  .string()
  .refine((p) => p.split('.').every((s) => s.length > 0), {
    error: 'must be dot-separated non-empty segments',
  });

/** Zod schema of {@link RedactConfigOptions}. */
const redactConfigOptionsSchema = z.object({
  /** Dot paths whose string values are redacted (`*` = any one segment). */
  paths: z.array(redactPathSchema).readonly(),
  /** The replacement (default {@link REDACTED}). */
  marker: z.string().min(1).optional(),
});

/**
 * Options of {@link redactConfig} and the config handlers' `redact` option.
 *
 * @interface
 */
export type RedactConfigOptions = z.infer<typeof redactConfigOptionsSchema>;

/** Stands for any one segment (`*` in a path option). */
const ANY = Symbol('any');

/** One path segment: a literal key, or {@link ANY}. */
type Segment = string | typeof ANY;

/**
 * An object or array, traversed by its own enumerable keys, as
 * `JSON.stringify` does (class instances included).
 */
function isContainer(
  value: unknown,
): value is Record<string, unknown> | unknown[] {
  return typeof value === 'object' && value !== null;
}

/**
 * Set an own data property, never a setter: a raw `"__proto__"` key stays
 * data instead of replacing the object's prototype.
 */
function setOwn(target: object, key: string, value: unknown): void {
  Object.defineProperty(target, key, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}

/** Own keys of a container (array indices as strings). */
const keysOf = (value: Record<string, unknown> | unknown[]): string[] =>
  Object.keys(value);

/** Read an own key of a container. */
function child(value: unknown, key: string): unknown {
  if (!isContainer(value) || !Object.hasOwn(value, key)) return undefined;
  return (value as Record<string, unknown>)[key];
}

/**
 * Each consumer slice's `$secrets` fields, as literal paths.
 *
 * @param config - A config (only `config.consumers` is read).
 * @returns `['consumers', id, field]` for each named field.
 */
function consumerSecretPatterns(config: unknown): Segment[][] {
  const consumers = child(config, 'consumers');
  if (!isContainer(consumers) || Array.isArray(consumers)) return [];
  const patterns: Segment[][] = [];
  for (const id of keysOf(consumers)) {
    const secrets = child(consumers[id], '$secrets');
    if (!Array.isArray(secrets)) continue;
    for (const field of secrets) {
      if (typeof field === 'string') patterns.push(['consumers', id, field]);
    }
  }
  return patterns;
}

/**
 * Every pattern that applies to `config`: the option's paths plus its
 * consumer slices' `$secrets` fields.
 *
 * @param config - The config the patterns will be matched against.
 * @param paths - Dot paths from the options.
 * @param secretsFrom - Further configs whose `$secrets` count (the apply
 *   handler passes the merged config when checking a patch).
 */
export function redactionPatterns(
  config: unknown,
  paths: readonly string[],
  secretsFrom: readonly unknown[] = [],
): Segment[][] {
  return [
    ...paths.map((p) => p.split('.').map((s) => (s === '*' ? ANY : s))),
    ...[config, ...secretsFrom].flatMap(consumerSecretPatterns),
  ];
}

/**
 * The concrete paths in `value` that match a pattern and hold a string.
 *
 * @param value - The value to search.
 * @param patterns - From {@link redactionPatterns}.
 * @returns Each matching path as its segments, without duplicates.
 */
export function matchRedactedPaths(
  value: unknown,
  patterns: readonly Segment[][],
): string[][] {
  const found = new Map<string, string[]>();
  const walk = (node: unknown, pattern: Segment[], at: string[]): void => {
    if (pattern.length === 0) {
      if (typeof node === 'string') found.set(JSON.stringify(at), at);
      return;
    }
    if (!isContainer(node)) return;
    const [head, ...rest] = pattern;
    const keys = head === ANY ? keysOf(node) : [head];
    for (const key of keys) {
      if (Object.hasOwn(node, key)) {
        walk((node as Record<string, unknown>)[key], rest, [...at, key]);
      }
    }
  };
  for (const pattern of patterns) walk(value, pattern, []);
  return [...found.values()];
}

/**
 * Deep copy with JSON semantics: a value with `toJSON` (a `Date`) is
 * copied as what `toJSON` returns; objects (class instances included)
 * become plain objects of their own enumerable keys; arrays stay arrays.
 * What `JSON.stringify` makes of the copy equals what it makes of the
 * input, so nothing sent can bypass redaction.
 */
function copy(value: unknown): unknown {
  if (!isContainer(value)) return value;
  const { toJSON } = value as { toJSON?: unknown };
  if (typeof toJSON === 'function') return copy(toJSON.call(value));
  if (Array.isArray(value)) return value.map(copy);
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) setOwn(out, key, copy(item));
  return out;
}

/**
 * Redact a config for a response.
 *
 * @remarks
 * Returns a deep copy in which each string value at a path in `paths`, and
 * at each field a consumer slice's `$secrets` names, is the marker.
 * Non-string values, and the `$secrets` lists themselves, are unchanged.
 * The input is never modified. The copy follows JSON semantics (class
 * instances become plain objects, `toJSON` is applied), so its JSON equals
 * the input's apart from the redacted values.
 *
 * @example
 * ```ts
 * redactConfig(config, { paths: ['keys.*.key', 'api.apiKey'] });
 * ```
 *
 * @param config - The config (any JSON-like value).
 * @param options - Paths and marker; validated, `TypeError` when invalid.
 * @returns The redacted copy.
 */
export function redactConfig<T>(config: T, options: RedactConfigOptions): T {
  return redactCopy(config, parseRedactOptions(options), []) as T;
}

/**
 * The redacted copy, with further configs' `$secrets` counted.
 *
 * @param config - The config.
 * @param options - Validated options.
 * @param secretsFrom - Further configs whose `$secrets` count.
 * @returns The redacted copy.
 */
function redactCopy(
  config: unknown,
  { paths, marker }: RedactConfigOptions,
  secretsFrom: readonly unknown[],
): unknown {
  const out = copy(config);
  const patterns = redactionPatterns(out, paths, secretsFrom);
  for (const path of matchRedactedPaths(out, patterns)) {
    const parent = path
      .slice(0, -1)
      .reduce<unknown>((node, key) => child(node, key), out);
    // `copy` made every key an own data property, so this never hits a setter.
    (parent as Record<string, unknown>)[path[path.length - 1]] =
      marker ?? REDACTED;
  }
  return out;
}

/**
 * Validate redaction options.
 *
 * @param options - The options as given.
 * @returns The parsed options.
 * @throws TypeError naming the invalid field.
 */
export function parseRedactOptions(
  options: RedactConfigOptions,
): RedactConfigOptions {
  const parsed = redactConfigOptionsSchema.safeParse(options);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  throw new TypeError(
    `redact: ${issue.path.join('.') || '(options)'} ${issue.message}`,
  );
}

/**
 * Paths at which a config patch writes the marker back.
 *
 * @remarks
 * A GET → edit → `replace: true` round trip would otherwise save the marker
 * as the value. The paths counted are the option's paths and each consumer
 * slice's `$secrets` fields, from the patch or from `secretsFrom`.
 *
 * @param patch - The patch as sent.
 * @param secretsFrom - Configs whose `$secrets` also count (the file as
 *   read, and the merged result).
 * @param options - The handler's validated `redact` option.
 * @returns Dot paths (sorted) whose patch value is exactly the marker.
 */
export function markerWriteBackPaths(
  patch: unknown,
  secretsFrom: readonly unknown[],
  options: RedactConfigOptions,
): string[] {
  const marker = options.marker ?? REDACTED;
  const patterns = redactionPatterns(patch, options.paths, secretsFrom);
  return matchRedactedPaths(patch, patterns)
    .filter(
      (path) =>
        path.reduce<unknown>((node, key) => child(node, key), patch) === marker,
    )
    .map((path) => path.join('.'))
    .sort();
}

/**
 * A handler's response config: {@link redactConfig} with the handler's
 * `redact` option; without it, only consumer `$secrets` fields, and the
 * config itself (not a copy) when it has none, so a handler without the
 * option answers exactly as before.
 *
 * @param config - The config to send.
 * @param redact - The handler's validated `redact` option, if any.
 * @param secretsFrom - Further configs whose `$secrets` count (the apply
 *   handler passes the raw merged config, whose `$secrets` a schema may
 *   strip from the parsed one).
 * @returns The config to send.
 */
export function redactForResponse(
  config: unknown,
  redact: RedactConfigOptions | undefined,
  secretsFrom: readonly unknown[] = [],
): unknown {
  if (redact) return redactCopy(config, redact, secretsFrom);
  const secrets = [config, ...secretsFrom].flatMap(consumerSecretPatterns);
  if (secrets.length === 0) return config;
  return redactCopy(config, { paths: [] }, secretsFrom);
}
