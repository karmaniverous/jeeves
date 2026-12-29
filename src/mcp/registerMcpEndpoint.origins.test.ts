/**
 * `allowedOrigins` on `/mcp` (0.14.0 V.1): the default refuses a foreign
 * browser origin, and `'*'` leaves `authenticate` in force.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { defineCatalog } from '../catalog/defineCatalog.js';
import { registerCatalogRoutes } from '../fastify/registerCatalogRoutes.js';
import {
  type McpEndpointOptions,
  registerMcpEndpoint,
} from './registerMcpEndpoint.js';
import { rpcTo } from './testing/index.js';

const CATALOG = defineCatalog([
  {
    name: 'getThing',
    method: 'GET',
    path: '/things/:id',
    description: 'Get a thing.',
    params: z.object({ id: z.string() }),
    response: z.object({ id: z.string() }),
    auth: 'none',
    kind: 'read',
  },
]);

const FOREIGN = { origin: 'https://client.example' };

let app: FastifyInstance;
/** Calls the catalog route received. */
let calls: number;

afterEach(async () => {
  await app.close();
});

/** An app with `setup` applied first, the catalog route and `/mcp`. */
async function build(
  options: Partial<McpEndpointOptions<typeof CATALOG>> = {},
  setup: (app: FastifyInstance) => void = () => undefined,
): Promise<void> {
  calls = 0;
  app = Fastify({ logger: false });
  setup(app);
  await registerCatalogRoutes(app, CATALOG, {
    getThing: ({ params }) => {
      calls++;
      return Promise.resolve({ status: 200, body: { id: params.id } });
    },
  });
  registerMcpEndpoint(app, {
    name: 'acme',
    version: '1.0.0',
    catalog: CATALOG,
    prefix: 'acme',
    tools: { getThing: true },
    authenticate: () => undefined,
    ...options,
  });
  await app.ready();
}

const listTools = (headers: Record<string, string> = {}) =>
  rpcTo(app, 'tools/list', {}, { headers });

describe('registerMcpEndpoint allowedOrigins', () => {
  it(
    'refuses a foreign Origin by default and with a list',
    {
      meta: {
        harm: 'access',
        catches:
          "Any website that a user visits can call the MCP server from the user's browser.",
      },
    },
    async () => {
      await build();
      expect((await listTools(FOREIGN)).statusCode).toBe(403);
      await app.close();

      await build({ allowedOrigins: ['app.example'] });
      expect((await listTools(FOREIGN)).statusCode).toBe(403);
      expect(calls).toBe(0);
    },
  );

  it(
    "'*' still runs authenticate",
    {
      meta: {
        harm: 'access',
        catches:
          "With allowedOrigins '*' the server no longer checks who is calling.",
      },
    },
    async () => {
      const authenticate = vi.fn(() => {
        throw Object.assign(new Error('No token'), { statusCode: 401 });
      });
      await build({ allowedOrigins: '*', authenticate }, (app) => {
        app.setErrorHandler(async (error: Error, _request, reply) => {
          await reply
            .status(401)
            .header('www-authenticate', 'Bearer resource_metadata="/meta"')
            .send({ error: error.message });
        });
      });

      const res = await listTools(FOREIGN);

      expect(authenticate).toHaveBeenCalledTimes(1);
      expect(res.statusCode).toBe(401);
      expect(res.headers['www-authenticate']).toBe(
        'Bearer resource_metadata="/meta"',
      );
    },
  );
});
