import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { buildCatalogRequest } from './buildCatalogRequest.js';
import { defineCatalog } from './defineCatalog.js';

/** One POST entry per body strictness. */
const catalog = defineCatalog(
  (
    [
      ['loose', z.looseObject({ a: z.string() })],
      ['plain', z.object({ a: z.string() })],
    ] as const
  ).map(([name, body]) => ({
    name,
    method: 'POST' as const,
    path: `/${name}`,
    description: `${name} body.`,
    body,
    response: z.object({}),
    auth: 'none' as const,
    kind: 'write' as const,
  })),
);
const input = { a: 'v', extra: { n: 1 } };

describe('loose request bodies', () => {
  it(
    'the client sends unnamed fields only for a loose body',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'Fields that a loose body allows are dropped before they are sent, and the call reports success.',
      },
    },
    () => {
      expect(buildCatalogRequest(catalog.byName('loose'), input).body).toEqual({
        a: 'v',
        extra: { n: 1 },
      });
      expect(buildCatalogRequest(catalog.byName('plain'), input).body).toEqual({
        a: 'v',
      });
    },
  );
});
