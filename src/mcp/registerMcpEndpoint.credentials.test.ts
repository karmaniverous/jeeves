/**
 * `/mcp` forwards only the selected tools' credential headers, or the
 * `credentialHeaders` subset (spec 5.10, Decision 105).
 */
import type { IncomingHttpHeaders } from 'node:http';

import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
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
    name: 'whoami',
    method: 'GET',
    path: '/whoami',
    description: 'Who am I.',
    response: z.object({}),
    auth: { schemes: [{ in: 'bearer' }, { in: 'header', name: 'X-Tool-Key' }] },
    kind: 'read',
  },
  // A key-exchange route, not a tool, declaring jeeves-server's X-API-Key.
  {
    name: 'exchange',
    method: 'POST',
    path: '/exchange',
    description: 'Exchange a key.',
    response: z.object({}),
    auth: { schemes: [{ in: 'header', name: 'X-API-Key' }] },
    kind: 'write',
  },
]);

const SENT = {
  authorization: 'Bearer t',
  'x-tool-key': 'tk',
  'x-api-key': 'ak',
  cookie: 'session=s',
};

let app: FastifyInstance;
let seen: IncomingHttpHeaders[];

afterEach(async () => {
  await app.close();
});

/** An app whose `whoami` route records its headers, with `/mcp`. */
async function build(
  options: Partial<McpEndpointOptions<typeof CATALOG>> = {},
): Promise<void> {
  seen = [];
  app = Fastify({ logger: false });
  await registerCatalogRoutes(app, CATALOG, {
    whoami: (_input, request) => {
      seen.push(request.headers);
      return Promise.resolve({ status: 200, body: {} });
    },
    exchange: () => Promise.resolve({ status: 200, body: {} }),
  });
  registerMcpEndpoint(app, {
    name: 'acme',
    version: '1.0.0',
    catalog: CATALOG,
    prefix: 'acme',
    tools: { whoami: true },
    authenticate: () => undefined,
    ...options,
  });
  await app.ready();
}

/** Call `acme_whoami` with every credential header; the headers it got. */
async function forwarded(): Promise<string[]> {
  const res = await rpcTo(
    app,
    'tools/call',
    { name: 'acme_whoami', arguments: {} },
    { headers: SENT },
  );
  expect(resultOf(res).isError).toBe(false);
  return Object.keys(SENT).filter((name) => name in (seen.at(-1) ?? {}));
}

describe('registerMcpEndpoint credential headers', () => {
  it("forwards the selected tool's headers, not a non-tool route's X-API-Key", async () => {
    await build();
    expect(await forwarded()).toEqual(['authorization', 'x-tool-key']);
  });

  it('narrows to credentialHeaders', async () => {
    await build({ credentialHeaders: ['x-tool-key'] });
    expect(await forwarded()).toEqual(['x-tool-key']);
  });

  it('forwards nothing with credentialHeaders: []', async () => {
    await build({ credentialHeaders: [] });
    expect(await forwarded()).toEqual([]);
  });

  it('reports an unknown tool before a credentialHeaders mistake (review N3)', () => {
    const target = Fastify({ logger: false });
    expect(() => {
      registerMcpEndpoint(target, {
        name: 'acme',
        version: '1.0.0',
        catalog: CATALOG,
        prefix: 'acme',
        tools: { whoami: true, nope: true } as never,
        authenticate: () => undefined,
        credentialHeaders: ['x-api-key'],
      });
    }).toThrow(/unknown catalog entry "nope"/);
    app = target;
  });

  it.each([
    [['x-api-key'], /"x-api-key" is not a credential header/],
    [['cookie'], /a cookie is never forwarded/],
  ])('throws at registration for credentialHeaders %j', (names, message) => {
    const target = Fastify({ logger: false });
    expect(() => {
      registerMcpEndpoint(target, {
        name: 'acme',
        version: '1.0.0',
        catalog: CATALOG,
        prefix: 'acme',
        tools: { whoami: true },
        authenticate: () => undefined,
        credentialHeaders: names,
      });
    }).toThrow(message);
    app = target;
  });
});
