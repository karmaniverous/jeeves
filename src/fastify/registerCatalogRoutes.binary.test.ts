import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { defineCatalog } from '../catalog/defineCatalog.js';
import { registerCatalogRoutes } from './registerCatalogRoutes.js';

const catalog = defineCatalog([
  {
    name: 'upload',
    method: 'PUT',
    path: '/upload',
    description: 'Upload a file.',
    requestContentType: 'application/octet-stream',
    bodyLimit: 16,
    response: z.object({}),
    auth: 'none',
    kind: 'write',
  },
]);

describe('binary request bodies', () => {
  it(
    'hands the handler the bytes as they were sent',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'An uploaded file is decoded as text before the handler stores it.',
      },
    },
    async () => {
      const received: unknown[] = [];
      const app = Fastify({ logger: false });
      await registerCatalogRoutes(app, catalog, {
        upload: ({ body }) => {
          received.push(body);
          return Promise.resolve({ status: 200, body: {} });
        },
      });
      // Not valid UTF-8, so decoding it would change it.
      const payload = Buffer.from([0xff, 0xfe, 0x00, 0x80]);
      const res = await app.inject({
        method: 'PUT',
        url: '/upload',
        headers: { 'content-type': 'application/octet-stream' },
        payload,
      });
      expect(res.statusCode).toBe(200);
      expect(received).toEqual([payload]);
      await app.close();
    },
  );
});
