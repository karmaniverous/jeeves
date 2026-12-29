import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { buildCatalogRequest } from './buildCatalogRequest.js';

describe('buildCatalogRequest', () => {
  it(
    'encodes a path parameter',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'An id with a slash is not encoded, so a delete or a write reaches another item.',
      },
    },
    () => {
      const entry = {
        name: 'deleteThing',
        method: 'DELETE',
        path: '/things/:id',
        description: 'Delete a thing.',
        params: z.object({ id: z.string() }),
        response: z.object({}),
        auth: 'none',
        kind: 'destructive',
      } as const;
      expect(buildCatalogRequest(entry, { id: 'a b/c' }).path).toBe(
        '/things/a%20b%2Fc',
      );
    },
  );
});
