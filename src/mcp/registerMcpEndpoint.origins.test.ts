/**
 * `allowedOrigins` on `/mcp` (0.14.0 V.1): `'*'` turns the `Origin` check off,
 * the default refuses a foreign browser origin, a request without `Origin`
 * passes either way; `authenticate` and the app's reply headers still apply.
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
import { resultOf, rpcTo } from './testing/index.js';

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

describe("registerMcpEndpoint allowedOrigins: '*'", () => {
  it('passes a foreign Origin through to the tools', async () => {
    await build({ allowedOrigins: '*' });

    expect((await listTools(FOREIGN)).statusCode).toBe(200);
    const res = await rpcTo(
      app,
      'tools/call',
      { name: 'acme_get_thing', arguments: { id: 'x' } },
      { headers: FOREIGN },
    );
    expect(res.statusCode).toBe(200);
    expect(resultOf(res)).toMatchObject({ isError: false });
    expect(calls).toBe(1);
  });

  it('refuses the same Origin by default and with a list', async () => {
    await build();
    expect((await listTools(FOREIGN)).statusCode).toBe(403);
    await app.close();

    await build({ allowedOrigins: ['app.example'] });
    expect((await listTools(FOREIGN)).statusCode).toBe(403);
    expect(calls).toBe(0);
  });

  it.each<Partial<McpEndpointOptions<typeof CATALOG>>>([
    { allowedOrigins: '*' },
    {},
    { allowedOrigins: ['app.example'] },
  ])('passes a request without Origin with %o', async (options) => {
    await build(options);
    expect((await listTools()).statusCode).toBe(200);
  });

  it('throws at registration for a bare hostname string (a JavaScript caller)', () => {
    app = Fastify({ logger: false });
    // A bare string would reach the SDK's `includes`, a substring match.
    const allowedOrigins = 'app.example.com' as unknown as '*';
    expect(() => {
      registerMcpEndpoint(app, {
        name: 'acme',
        version: '1.0.0',
        catalog: CATALOG,
        prefix: 'acme',
        tools: { getThing: true },
        authenticate: () => undefined,
        allowedOrigins,
      });
    }).toThrow(
      `registerMcpEndpoint: allowedOrigins must be '*' or a list of hostnames, not the string "app.example.com".`,
    );
  });

  it('still runs authenticate, whose refusal reaches the error handler', async () => {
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
  });

  it("keeps headers the app's plugins set on the reply", async () => {
    await build({ allowedOrigins: '*' }, (app) => {
      app.addHook('onRequest', async (_request, reply) => {
        reply.header('access-control-allow-origin', '*');
        reply.header('access-control-expose-headers', 'WWW-Authenticate');
      });
    });

    const res = await listTools(FOREIGN);

    expect(res.statusCode).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('*');
    expect(res.headers['access-control-expose-headers']).toBe(
      'WWW-Authenticate',
    );
  });
});
