/**
 * Fixture catalog for the 0.14.0 tool-definition baseline (0.15.0 row W1):
 * every schema shape `catalogToolDefinition` converts, with no defaulted
 * field anywhere. No IO.
 *
 * @remarks
 * Standard entries, path, query and body slots, a wildcard with an alias,
 * `z.stringbool()`, `z.coerce`, `queryArray`, nested objects, arrays of
 * objects, records, plain and discriminated unions, nullable, optional and
 * `unknown` fields, and a loose body. Its definitions, as 0.14.0 built
 * them, are `toolDefinitions-0.14.0.json` beside this file; change neither,
 * or the baseline no longer proves anything.
 *
 * @module
 */

import { z } from 'zod';

import { defineCatalog } from '../../catalog/defineCatalog.js';
import { queryArray } from '../../catalog/queryArray.js';
import { standardEntries } from '../../catalog/standardEntries.js';

const point = z.object({ x: z.number(), y: z.number().optional() });

/** The fixture catalog. */
export const toolFixtureCatalog = defineCatalog([
  ...standardEntries('fixture', { auth: { config: 'none' } }),
  {
    name: 'searchThings',
    method: 'POST',
    path: '/things/:kind/search',
    description: 'Search things.',
    params: z.object({ kind: z.enum(['a', 'b']) }),
    query: z.object({
      tags: queryArray(z.coerce.number()).optional(),
      exact: z.stringbool().optional(),
      limit: z.coerce.number().int().positive().optional(),
    }),
    body: z.object({
      text: z.string(),
      near: point.nullable(),
      path: z.array(point).optional(),
      weights: z.record(z.string(), point).optional(),
      shape: z.union([point, z.string()]).optional(),
      filter: z
        .discriminatedUnion('kind', [
          z.object({ kind: z.literal('tag'), tag: z.string() }),
          z.object({ kind: z.literal('all') }),
        ])
        .optional(),
      extra: z.unknown(),
    }),
    response: z.object({ hits: z.array(z.string()) }),
    auth: 'none',
    kind: 'read',
  },
  {
    name: 'putFile',
    method: 'PUT',
    path: '/files/*',
    description: 'Write a file.',
    params: z.object({ '*': z.string() }),
    body: z.looseObject({ content: z.string() }),
    response: z.object({ ok: z.boolean() }),
    auth: 'none',
    kind: 'write',
  },
  {
    name: 'dropAll',
    method: 'POST',
    path: '/drop',
    description: 'Drop everything.',
    response: z.object({ ok: z.boolean() }),
    auth: 'none',
    kind: 'destructive',
  },
]);

/** Input aliases per entry, as a tool selection would give them. */
export const toolFixtureAliases: Partial<
  Record<string, Record<string, string>>
> = {
  putFile: { '*': 'path' },
  configApply: { patch: 'config' },
};
