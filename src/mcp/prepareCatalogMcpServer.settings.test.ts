/**
 * `/mcp` tool settings are the shared catalog tool settings (Decision 127),
 * validated when the tools are prepared, and a defaulted field may be
 * omitted end to end (Decisions 124, 129).
 */
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { defineCatalog } from '../catalog/defineCatalog.js';
import { registerCatalogRoutes } from '../fastify/registerCatalogRoutes.js';
import {
  type CatalogMcpContent,
  prepareCatalogMcpServer,
} from './catalogMcpServer.js';
import { injectTransport } from './injectTransport.js';
import { textOf } from './testing/index.js';

const CATALOG = defineCatalog([
  {
    name: 'createJob',
    method: 'POST',
    path: '/jobs',
    description: 'Create a job.',
    body: z.object({
      id: z.string(),
      enabled: z.boolean().default(true),
      schedule: z.object({
        cron: z.string(),
        timezone: z.string().default('UTC'),
      }),
    }),
    response: z.object({
      id: z.string(),
      enabled: z.boolean(),
      timezone: z.string(),
    }),
    auth: 'none',
    kind: 'write',
  },
]);

type Content = CatalogMcpContent<typeof CATALOG>;

const base: Content = {
  name: 'srv',
  version: '1.0.0',
  catalog: CATALOG,
  prefix: 'runner',
  tools: { createJob: true },
};

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function serve(content: Content) {
  app = Fastify({ logger: false });
  await registerCatalogRoutes(app, CATALOG, {
    createJob: ({ body }) =>
      Promise.resolve({
        status: 200,
        body: {
          id: body.id,
          enabled: body.enabled,
          timezone: body.schedule.timezone,
        },
      }),
  });
  await app.ready();
  const server = prepareCatalogMcpServer(content)(injectTransport(app));
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
}

describe('prepareCatalogMcpServer: shared settings', () => {
  it('publishes defaulted fields, at every depth, as not required', async () => {
    const client = await serve(base);
    const [tool] = (await client.listTools()).tools;
    const schema = tool.inputSchema as {
      required?: string[];
      properties: Record<string, { required?: string[] }>;
    };
    expect(schema.required).toEqual(['id', 'schedule']);
    expect(schema.properties.schedule.required).toEqual(['cron']);
  });

  it('accepts a call that omits them, and the service applies its defaults', async () => {
    const client = await serve(base);
    const result = await client.callTool({
      name: 'runner_create_job',
      arguments: { id: 'j1', schedule: { cron: '* * * * *' } },
    });
    expect(result.isError).toBeFalsy();
    expect(JSON.parse(textOf(result))).toEqual({
      id: 'j1',
      enabled: true,
      timezone: 'UTC',
    });
  });

  it.each([
    [{ timeoutMs: 0 }, 'invalid settings'],
    [{ timeoutMs: 1.5 }, 'invalid settings'],
    [{ defaults: { nope: 1 } }, 'defaults parameter "nope" is not a parameter'],
  ])('throws at preparation for %j', (settings, message) => {
    expect(() =>
      prepareCatalogMcpServer({ ...base, tools: { createJob: settings } }),
    ).toThrow(message);
  });
});
