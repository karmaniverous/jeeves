import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { defineCatalog } from '../catalog/defineCatalog.js';
import type {
  CatalogResponse,
  CatalogTransport,
} from '../catalog/httpTransport.js';
import {
  type CatalogMcpServerOptions,
  createCatalogMcpServer,
} from './catalogMcpServer.js';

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
  {
    name: 'putThing',
    method: 'POST',
    path: '/things',
    description: 'Store a thing.',
    body: z.object({ value: z.string(), mode: z.string().optional() }),
    response: z.object({ ok: z.boolean() }),
    auth: { schemes: [{ in: 'bearer' }] },
    kind: 'write',
  },
  {
    name: 'dropAll',
    method: 'POST',
    path: '/drop',
    description: 'Drop everything.',
    response: z.object({ ok: z.boolean() }),
    auth: 'none',
    kind: 'destructive',
  },
]);

type Options = CatalogMcpServerOptions<typeof CATALOG>;

const reply = (body: unknown): CatalogResponse =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

async function connect(
  overrides: Partial<Omit<Options, 'transport'>> & {
    transport?: ReturnType<typeof vi.fn<CatalogTransport>>;
  } = {},
) {
  const transport =
    overrides.transport ??
    vi.fn<CatalogTransport>().mockResolvedValue(reply({ id: '1' }));
  const server = createCatalogMcpServer({
    name: 'things',
    version: '1.0.0',
    catalog: CATALOG,
    prefix: 'things',
    tools: { getThing: true },
    timeoutMs: 30_000,
    ...overrides,
    transport,
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return { client, transport };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createCatalogMcpServer', () => {
  it(
    'uses the per-tool timeout over the server default',
    {
      meta: {
        harm: 'unwanted-run',
        catches:
          'A long call is given up too early, and the agent does it a second time.',
      },
    },
    async () => {
      const timeout = vi.spyOn(AbortSignal, 'timeout');
      const { client } = await connect({
        tools: { getThing: { timeoutMs: 50 }, putThing: true },
        transport: vi
          .fn<CatalogTransport>()
          .mockImplementation(() =>
            Promise.resolve(reply({ id: '1', ok: true })),
          ),
      });

      await client.callTool({
        name: 'things_get_thing',
        arguments: { id: '1' },
      });
      await client.callTool({
        name: 'things_put_thing',
        arguments: { value: 'v' },
      });

      expect(timeout.mock.calls.map(([ms]) => ms)).toEqual([50, 30_000]);
    },
  );

  it(
    'derives annotations from the entry kind',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'A tool that deletes is marked as harmless, so an app runs it without asking.',
      },
    },
    async () => {
      const { client } = await connect({
        tools: { getThing: true, putThing: true, dropAll: true },
      });

      const { tools } = await client.listTools();

      expect(tools.map((t) => t.annotations ?? {})).toEqual([
        { readOnlyHint: true },
        {},
        { destructiveHint: true },
      ]);
    },
  );

  it(
    'refuses an unselected entry as an unknown tool',
    {
      meta: {
        harm: 'access',
        catches:
          'A route that is not offered as a tool can still be called through MCP.',
      },
    },
    async () => {
      const { client, transport } = await connect();

      await expect(
        client.callTool({ name: 'things_drop_all', arguments: {} }),
      ).rejects.toThrow('Tool things_drop_all not found');
      expect(transport).not.toHaveBeenCalled();
    },
  );
});
