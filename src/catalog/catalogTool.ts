/**
 * The shared catalog tool definition and tool result mapping (spec 5.7).
 *
 * @remarks
 * Plugin tools use these now; MCP tools reuse them (#136). Plugin-only
 * settings such as `catalogMode` are added by the toolset, not here.
 *
 * @module
 */

import { z } from 'zod';

import { fail, ok } from '../plugin/results.js';
import type { ToolResult } from '../plugin/types.js';
import {
  buildCatalogRequest,
  type CatalogRequest,
  mergedInputSchema,
} from './buildCatalogRequest.js';
import { invalidInputError } from './clientError.js';
import type { CatalogResponse } from './httpTransport.js';
import {
  isJsonContentType,
  isTextContentType,
  shapeOf,
} from './schemaHelpers.js';
import {
  fillDefaults,
  relaxedObjects,
  relaxedRequired,
  stripPaths,
} from './toolDefaults.js';
import { type CatalogToolPresets, checkToolPresets } from './toolSettings.js';
import type { CatalogEntry, EntryKind } from './types.js';

/** Tool names agents accept. */
const TOOL_NAME = /^[a-zA-Z0-9_-]{1,64}$/;

/**
 * Tool name for an entry: `prefix_snake_case_name`.
 *
 * @param prefix - Tool prefix (normally the component name).
 * @param name - camelCase entry name.
 * @returns The tool name.
 * @throws Error when the result isn't 1-64 characters of `[a-zA-Z0-9_-]`.
 */
export function toToolName(prefix: string, name: string): string {
  const tool = `${prefix}_${name.replace(/([A-Z])/g, '_$1').toLowerCase()}`;
  if (!TOOL_NAME.test(tool))
    throw new Error(
      `Tool name "${tool}" must match ${String(TOOL_NAME)} (1-64 characters of letters, digits, _ or -)`,
    );
  return tool;
}

/** Tool behaviour hints derived from an entry's `kind`. */
export interface CatalogToolAnnotations {
  /** Set for `read` entries. */
  readOnlyHint?: true;
  /** Set for `destructive` entries. */
  destructiveHint?: true;
}

/** A tool definition built from a catalog entry. */
export interface CatalogToolDefinition {
  /** Tool name. */
  name: string;
  /** Tool description. */
  description: string;
  /** JSON Schema of the tool parameters. */
  inputSchema: Record<string, unknown>;
  /** Behaviour hints. */
  annotations: CatalogToolAnnotations;
}

/** Options for {@link catalogToolDefinition}. */
export interface CatalogToolOptions extends CatalogToolPresets {
  /** Tool name prefix (normally the component name). */
  prefix: string;
  /** Description override; default the entry's. */
  description?: string;
  /**
   * Tool parameter names for entry fields, keyed by entry field: e.g.
   * `{ patch: 'config' }` exposes `patch` as `config`. A `'*'` path
   * parameter needs one, since `*` isn't a usable parameter name.
   */
  inputAliases?: Readonly<Record<string, string>>;
}

/**
 * Annotations for an entry kind.
 *
 * @param kind - Entry kind.
 * @returns `readOnlyHint` for `read`, `destructiveHint` for `destructive`,
 *   none for `write`.
 */
function annotationsOf(kind: EntryKind): CatalogToolAnnotations {
  if (kind === 'read') return { readOnlyHint: true };
  if (kind === 'destructive') return { destructiveHint: true };
  return {};
}

/**
 * Check aliases against an entry's fields.
 *
 * @param entry - Catalog entry.
 * @param fields - The entry's request field names.
 * @param aliases - Entry field to tool parameter name.
 * @throws Error for a `'*'` field without an alias, an alias of an unknown
 *   field, or an alias that collides with another field or alias.
 */
function checkAliases(
  entry: CatalogEntry,
  fields: string[],
  aliases: Readonly<Record<string, string>>,
): void {
  const at = `Tool for entry "${entry.name}"`;
  if (fields.includes('*') && !aliases['*'])
    throw new Error(`${at}: the '*' path parameter requires an input alias`);
  const names = new Set(fields.filter((f) => !(f in aliases)));
  for (const [field, alias] of Object.entries(aliases)) {
    if (!fields.includes(field))
      throw new Error(`${at}: input alias for unknown field "${field}"`);
    if (names.has(alias))
      throw new Error(`${at}: input alias "${alias}" collides with a field`);
    names.add(alias);
  }
}

/**
 * The entry's path parameter names (always required, never filled).
 *
 * @param entry - Catalog entry.
 * @returns Their names.
 */
const pathParamsOf = (entry: CatalogEntry): Set<string> =>
  new Set(Object.keys((entry.params && shapeOf(entry.params)) ?? {}));

/**
 * Build the tool definition for an entry.
 *
 * @remarks
 * The input schema is the merged `params`/`query`/`body` object converted in
 * output mode (the parsed shape tools pass), with `$schema` removed. In each
 * relaxed object (Decisions 124, 129) a field with a default is not
 * required; path parameters always are. Aliased fields are renamed, `fixed`
 * parameters removed and `defaults` parameters no longer required.
 *
 * @param entry - Catalog entry.
 * @param options - Prefix, description override, input aliases and presets.
 * @returns The definition.
 * @throws Error for an invalid tool name, invalid aliases, a `defaults` or
 *   `fixed` key that names no parameter or a parameter in both, or an entry
 *   with a binary request body (spec 5.8): tool input is JSON, so such an
 *   entry can never be a tool.
 */
export function catalogToolDefinition(
  entry: CatalogEntry,
  options: CatalogToolOptions,
): CatalogToolDefinition {
  if (entry.requestContentType !== undefined)
    throw new Error(
      `Tool for entry "${entry.name}": an entry with a binary request body cannot be a tool`,
    );
  const aliases = options.inputAliases ?? {};
  const merged = mergedInputSchema(entry);
  checkAliases(entry, Object.keys(merged.shape), aliases);

  const relaxed = relaxedObjects(merged);
  const pathParams = pathParamsOf(entry);
  const schema = z.toJSONSchema(merged, {
    io: 'output',
    override: ({ zodSchema, jsonSchema }) => {
      if (!relaxed.has(zodSchema) || !Array.isArray(jsonSchema.required))
        return;
      const required = relaxedRequired(
        zodSchema,
        jsonSchema.required,
        zodSchema === merged ? pathParams : undefined,
      );
      if (required.length > 0) jsonSchema.required = required;
      else delete jsonSchema.required;
    },
  }) as {
    $schema?: string;
    properties?: Record<string, unknown>;
    required?: string[];
  } & Record<string, unknown>;
  const rename = (field: string) => aliases[field] ?? field;
  const parameters = Object.keys(schema.properties ?? {}).map(rename);
  checkToolPresets(entry.name, parameters, options);
  const fixed = new Set(Object.keys(options.fixed ?? {}));
  const preset = new Set([...fixed, ...Object.keys(options.defaults ?? {})]);

  const inputSchema: Record<string, unknown> = { ...schema };
  delete inputSchema.$schema;
  if (schema.properties)
    inputSchema.properties = Object.fromEntries(
      Object.entries(schema.properties)
        .map(([k, v]) => [rename(k), v] as const)
        .filter(([k]) => !fixed.has(k)),
    );
  const required = (schema.required ?? [])
    .map(rename)
    .filter((name) => !preset.has(name));
  if (required.length > 0) inputSchema.required = required;
  else delete inputSchema.required;

  return {
    name: toToolName(options.prefix, entry.name),
    description: options.description ?? entry.description,
    inputSchema,
    annotations: annotationsOf(entry.kind),
  };
}

/**
 * Turn tool parameters into a request: map aliased parameters back to their
 * entry fields, encode parsed values to their wire form (e.g. a boolean for a
 * `z.stringbool()` query field becomes `'true'`), then build the request. An
 * omitted defaulted field of a relaxed object (Decision 129) is left off the
 * request, so the service applies its own default. Presets are applied by
 * the caller first (`applyToolPresets`).
 *
 * @param entry - Catalog entry.
 * @param params - Tool parameters (the parsed shape).
 * @param inputAliases - Entry field to tool parameter name, as given to
 *   {@link catalogToolDefinition}.
 * @returns The request.
 * @throws {@link CatalogClientError} with status 0 and the Zod issues for
 *   invalid parameters.
 */
export function toolInputToRequest(
  entry: CatalogEntry,
  params: Record<string, unknown>,
  inputAliases: Readonly<Record<string, string>> = {},
): CatalogRequest {
  const fieldOf = new Map(
    Object.entries(inputAliases).map(([field, alias]) => [alias, field]),
  );
  const input = Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      fieldOf.get(key) ?? key,
      value,
    ]),
  );
  const merged = mergedInputSchema(entry);
  const filled = fillDefaults(
    merged,
    input,
    relaxedObjects(merged),
    pathParamsOf(entry),
  );
  const encoded = z.safeEncode(merged, filled.value as typeof input);
  if (!encoded.success)
    throw invalidInputError(entry.name, encoded.error.issues);
  return buildCatalogRequest(
    entry,
    stripPaths(encoded.data, filled.filled) as never,
  );
}

/**
 * Map a response to a tool result, matching the 0.7.0 tools: 2xx JSON is
 * `ok(data)`, 2xx `text/*` is `ok(text)`, other 2xx bytes fail, and a non-2xx
 * status fails with `HTTP <status>: <body text>`.
 *
 * @param entry - Catalog entry.
 * @param res - Transport response.
 * @returns The tool result.
 */
export async function toolResultFromResponse(
  entry: CatalogEntry,
  res: CatalogResponse,
): Promise<ToolResult> {
  if (res.status >= 300)
    return fail(`HTTP ${String(res.status)}: ${await res.text()}`);
  if (isJsonContentType(entry.contentType)) return ok(await res.json());
  if (isTextContentType(entry.contentType as string))
    return ok(await res.text());
  return fail('Binary response is not supported as a tool result');
}
