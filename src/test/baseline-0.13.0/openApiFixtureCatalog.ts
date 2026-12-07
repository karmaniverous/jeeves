/**
 * Fixture catalog for the 0.13.0 OpenAPI baseline (0.14.0 row V1): every
 * mapping `buildOpenApiDocument` makes, as one catalog. No IO.
 *
 * @remarks
 * Standard entries under a bearer scheme, path, query and body slots, a
 * wildcard, `apiKey` schemes in a query, a cookie and a header, an
 * insider-only entry, binary and text responses, a binary request body,
 * two methods on one path and an unauthenticated entry. Its document, as
 * 0.13.0 generated it, is `openapi-0.13.0.json` beside this file; change
 * neither, or the baseline no longer proves anything.
 *
 * @module
 */

import { z } from 'zod';

import { defineCatalog } from '../../catalog/defineCatalog.js';
import { queryArray } from '../../catalog/queryArray.js';
import { standardEntries } from '../../catalog/standardEntries.js';

/** Document `info` for the fixture. */
export const fixtureInfo = {
  title: 'Fixture API',
  version: '0.13.0',
  description: 'The 0.13.0 OpenAPI baseline.',
};

/** The fixture catalog. */
export const fixtureCatalog = defineCatalog([
  ...standardEntries('fixture', {
    auth: { config: { schemes: [{ in: 'bearer' }] } },
  }),
  {
    name: 'searchThings',
    method: 'POST',
    path: '/things/:kind/search',
    description: 'Search things.',
    params: z.object({ kind: z.enum(['a', 'b']) }),
    query: z.object({ tags: queryArray(z.coerce.number()).optional() }),
    body: z.object({ text: z.string() }),
    response: z.object({ hits: z.array(z.string()) }),
    auth: {
      schemes: [
        { in: 'bearer' },
        { in: 'query', name: 'key' },
        { in: 'cookie', name: 'jeeves-session' },
      ],
      insiderOnly: true,
    },
    kind: 'read',
  },
  {
    name: 'getThing',
    method: 'GET',
    path: '/things/:id',
    description: 'Get a thing.',
    params: z.object({ id: z.string() }),
    response: z.object({ id: z.string() }),
    auth: { schemes: [{ in: 'header', name: 'x-api-key' }] },
    kind: 'read',
  },
  {
    name: 'deleteThing',
    method: 'DELETE',
    path: '/things/:id',
    description: 'Delete a thing.',
    params: z.object({ id: z.string() }),
    response: z.object({ deleted: z.boolean() }),
    auth: { schemes: [{ in: 'bearer' }] },
    kind: 'write',
  },
  {
    name: 'upload',
    method: 'PUT',
    path: '/upload/*',
    description: 'Upload a file.',
    params: z.object({ '*': z.string() }),
    response: z.object({ size: z.number() }),
    requestContentType: 'application/octet-stream',
    bodyLimit: 1024,
    auth: { schemes: [{ in: 'bearer' }] },
    kind: 'write',
  },
  {
    name: 'render',
    method: 'GET',
    path: '/render/*',
    description: 'Render a file.',
    params: z.object({ '*': z.string() }),
    response: z.instanceof(Uint8Array),
    contentType: 'image/png',
    auth: { schemes: [{ in: 'header', name: 'x-api-key' }] },
    kind: 'read',
  },
  {
    name: 'readme',
    method: 'GET',
    path: '/readme',
    description: 'Read the readme.',
    response: z.string(),
    contentType: 'text/markdown',
    auth: 'none',
    kind: 'read',
  },
]);
