import type { IncomingHttpHeaders } from 'node:http';

import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { defineCatalog } from '../catalog/defineCatalog.js';
import { registerCatalogRoutes } from '../fastify/registerCatalogRoutes.js';
import { registerMcpEndpoint } from './registerMcpEndpoint.js';
import { mcpClient } from './testing/index.js';

/** Bearer, or a session cookie (a browser's way in, never MCP's). */
const bearer = {
  schemes: [{ in: 'bearer' }, { in: 'cookie', name: 'session' }],
} as const;

const CATALOG = defineCatalog([
  {
    name: 'createThing',
    method: 'POST',
    path: '/things',
    description: 'Create a thing.',
    body: z.object({ name: z.string() }),
    response: z.object({ id: z.string(), name: z.string() }),
    auth: bearer,
    kind: 'write',
  },
]);

let app: FastifyInstance;
/** Headers of every request that `createThing` received. */
let seen: IncomingHttpHeaders[];

afterEach(async () => {
  await app.close();
});

/** An app with the `createThing` route and `/mcp`. */
async function build(): Promise<void> {
  seen = [];
  app = Fastify({ logger: false });
  app.addHook('onRequest', (request, _reply, done) => {
    if (request.url === '/things') seen.push(request.headers);
    done();
  });
  await registerCatalogRoutes(app, CATALOG, {
    createThing: ({ body }) =>
      Promise.resolve({ status: 201, body: { id: 'new', name: body.name } }),
  });
  registerMcpEndpoint(app, {
    name: 'acme',
    version: '1.2.3',
    catalog: CATALOG,
    prefix: 'acme',
    tools: { createThing: true },
    authenticate: () => undefined,
  });
  await app.ready();
}

describe('registerMcpEndpoint forwarding (spec 5.4, 5.5)', () => {
  it(
    'never forwards a cookie, even under a cookie scheme',
    {
      meta: {
        harm: 'access',
        catches:
          "A website uses the cookie of a signed-in user to call the server's routes through MCP.",
      },
    },
    async () => {
      await build();
      const { mcp } = await mcpClient(app, {
        headers: { authorization: 'Bearer test-key', cookie: 'session=abc' },
      });
      // createThing declares a cookie scheme; the route still sees no cookie.
      const result = await mcp.callTool({
        name: 'acme_create_thing',
        arguments: { name: 'n' },
      });
      expect(result.isError).toBe(false);
      expect(seen.at(-1)).toHaveProperty('authorization');
      expect(seen.at(-1)).not.toHaveProperty('cookie');
      await mcp.close();
    },
  );
});
