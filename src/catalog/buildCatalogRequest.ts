/**
 * Request building from one flat input object (spec 5.3).
 *
 * @module
 */

import { z } from 'zod';

import { invalidInputError } from './clientError.js';
import {
  acceptsUnnamedKeys,
  defOf,
  PATH_PARAM,
  REQUEST_SLOTS,
  shapeOf,
} from './schemaHelpers.js';
import type { CatalogEntry, HasRawBody } from './types.js';

/** Wire input of an optional slot schema; `unknown` when absent. */
export type SlotInput<S> = S extends z.ZodType ? z.input<S> : unknown;

/**
 * One flat input object for an entry: its `params`, `query` and `body`
 * fields merged (rule 4 keeps their names distinct). An entry with
 * `requestContentType` (spec 5.8) takes its raw request body as a required
 * `body` field instead, as `Uint8Array | Blob`.
 */
export type CatalogInput<E extends CatalogEntry> = SlotInput<E['params']> &
  SlotInput<E['query']> &
  (HasRawBody<E> extends true
    ? {
        /** Raw request body (a `Blob` is read to bytes). */
        readonly body: Uint8Array | Blob;
      }
    : SlotInput<E['body']>);

/** A built request, ready for a transport. */
export interface CatalogRequest {
  /** HTTP method. */
  method: CatalogEntry['method'];
  /** Path with parameters filled in and encoded. */
  path: string;
  /** Query pairs; a key repeats for each array item. */
  query: [string, string][];
  /** JSON body; absent when the entry has none. */
  body?: Record<string, unknown>;
  /**
   * Raw request body (spec 5.8), exclusive with `body`: sent with its own
   * `contentType` in place of `application/json`.
   */
  rawBody?: {
    /** The body's media type, sent as `Content-Type`. */
    contentType: string;
    /** The bytes. */
    data: Uint8Array;
  };
  /** Request headers (credentials are added by the caller). */
  headers: Record<string, string>;
}

/**
 * The merged object schema of an entry's request slots.
 *
 * @param entry - Catalog entry.
 * @returns A Zod object over every request field. Unnamed keys follow the
 *   body's catchall: kept for `z.looseObject`, checked for a typed
 *   `.catchall(...)`, rejected for `z.strictObject`, else dropped.
 */
export function mergedInputSchema(entry: CatalogEntry): z.ZodObject {
  const shape = Object.assign(
    {},
    ...REQUEST_SLOTS.map((slot) => {
      const schema = entry[slot];
      return schema ? shapeOf(schema) : {};
    }),
  ) as z.ZodRawShape;
  const merged = z.object(shape);
  const catchall = entry.body ? defOf(entry.body).catchall : undefined;
  return catchall ? merged.catchall(catchall) : merged;
}

/**
 * Fields of `input` that belong to a slot.
 *
 * @param entry - Catalog entry.
 * @param slot - Slot name.
 * @param input - Flat input.
 * @returns `[field, value]` pairs present and not undefined.
 */
function slotFields(
  entry: CatalogEntry,
  slot: 'params' | 'query' | 'body',
  input: Record<string, unknown>,
): [string, unknown][] {
  const schema = entry[slot];
  // Rule 3 guarantees an object schema.
  const shape = schema ? (shapeOf(schema) as Record<string, unknown>) : {};
  return Object.keys(shape)
    .filter((field) => input[field] !== undefined)
    .map((field) => [field, input[field]]);
}

/**
 * A path or query value as a string.
 *
 * @param value - Scalar value.
 * @returns Its string form.
 */
const asString = (value: unknown): string =>
  typeof value === 'string' ? value : String(value);

/**
 * Turn one flat input object into a request for an entry.
 *
 * @remarks
 * The input is validated with the merged schema first; values are then sent
 * in their wire (input) form: `:param` segments `encodeURIComponent`-encoded,
 * a `*` wildcard encoded per segment with `/` kept, query scalars as strings
 * and arrays as repeated keys, and body fields as JSON.
 *
 * @param entry - Catalog entry.
 * @param input - Flat input.
 * @returns The request.
 * @throws {@link CatalogClientError} with status 0 and the Zod issues when
 *   the input is invalid.
 */
export function buildCatalogRequest<E extends CatalogEntry>(
  entry: E,
  input: CatalogInput<E>,
): CatalogRequest {
  return requestFromInput(entry, input);
}

/**
 * {@link buildCatalogRequest} for callers inside the package whose entry is
 * only known at run time. The merged schema checks the input either way.
 *
 * @param entry - Catalog entry.
 * @param input - Flat input.
 * @returns The request.
 */
export function requestFromInput(
  entry: CatalogEntry,
  input: unknown,
): CatalogRequest {
  const flat = (input ?? {}) as Record<string, unknown>;
  const parsed = mergedInputSchema(entry).safeParse(flat);
  if (!parsed.success) throw invalidInputError(entry.name, parsed.error.issues);

  const params = Object.fromEntries(slotFields(entry, 'params', flat));
  const path = entry.path
    .replace(PATH_PARAM, (_m, name: string) =>
      encodeURIComponent(asString(params[name])),
    )
    .replace('*', () =>
      asString(params['*']).split('/').map(encodeURIComponent).join('/'),
    );

  const query = slotFields(entry, 'query', flat).flatMap(
    ([field, value]): [string, string][] =>
      (Array.isArray(value) ? value : [value]).map((v) => [field, asString(v)]),
  );

  const request: CatalogRequest = {
    method: entry.method,
    path,
    query,
    headers: {},
  };
  if (entry.body) {
    const named = new Set(Object.keys(mergedInputSchema(entry).shape));
    // A body with a catchall also carries the input keys no slot names; the
    // merged schema has already checked them against it.
    const unnamed = acceptsUnnamedKeys(entry.body)
      ? Object.entries(flat).filter(
          ([key, value]) => !named.has(key) && value !== undefined,
        )
      : [];
    request.body = Object.fromEntries([
      ...slotFields(entry, 'body', flat),
      ...unnamed,
    ]);
  }
  return request;
}
