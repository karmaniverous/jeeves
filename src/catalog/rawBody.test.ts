import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { createCatalogClient } from './createCatalogClient.js';
import { defineCatalog } from './defineCatalog.js';

const catalog = defineCatalog([
  {
    name: 'upload',
    method: 'PUT',
    path: '/upload',
    description: 'Upload a file.',
    requestContentType: 'application/octet-stream',
    bodyLimit: 1024,
    response: z.object({}),
    auth: 'none',
    kind: 'write',
  },
]);

describe('raw request bodies', () => {
  it.each([
    ['Uint8Array', new Uint8Array([1, 2, 3])],
    ['Blob', new Blob([new Uint8Array([1, 2, 3])])],
  ])(
    'the client sends a %s body as raw bytes with the entry content type',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'An uploaded file arrives as JSON text instead of its bytes, so the stored file is damaged.',
      },
    },
    async (_label, body) => {
      const fetchFn = vi.fn<typeof fetch>(() =>
        Promise.resolve(new Response('{}', { status: 200 })),
      );
      await createCatalogClient(catalog, {
        baseUrl: 'http://svc',
        fetch: fetchFn,
      }).upload({ body });
      const init = fetchFn.mock.calls[0][1];
      expect(new Headers(init?.headers).get('content-type')).toBe(
        'application/octet-stream',
      );
      expect(init?.body).toEqual(new Uint8Array([1, 2, 3]));
    },
  );
});
