/**
 * One prepared server per caller, and `fixed` inputs (spec 0.12.0 §5.2,
 * Decisions 94, 97).
 */
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { defineCatalog } from '../catalog/defineCatalog.js';
import type {
  CatalogResponse,
  CatalogTransport,
} from '../catalog/httpTransport.js';
import {
  type CatalogMcpContent,
  prepareCatalogMcpServer,
} from './catalogMcpServer.js';

const CATALOG = defineCatalog([
  {
    name: 'fileContent',
    method: 'GET',
    path: '/file',
    description: 'Read a file.',
    query: z.object({ path: z.string(), raw: z.string().optional() }),
    response: z.object({ path: z.string(), raw: z.string().optional() }),
    auth: 'none',
    kind: 'read',
  },
]);

type Content = CatalogMcpContent<typeof CATALOG>;

const base: Content = {
  name: 'srv',
  version: '1.0.0',
  catalog: CATALOG,
  prefix: 'srv',
  tools: { fileContent: true },
};

const reply = (body: unknown): CatalogResponse =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

async function connect(
  server: ReturnType<ReturnType<typeof prepareCatalogMcpServer>>,
) {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
}

describe('prepareCatalogMcpServer', () => {
  it(
    'binds each server to its own transport',
    {
      meta: {
        harm: 'access',
        catches:
          "One caller's tool call is sent with another caller's sign-in.",
      },
    },
    async () => {
      const serverFor = prepareCatalogMcpServer(base);
      const first = vi
        .fn<CatalogTransport>()
        .mockResolvedValue(reply({ path: '1' }));
      const second = vi
        .fn<CatalogTransport>()
        .mockResolvedValue(reply({ path: '2' }));
      const a = await connect(serverFor(first));
      const b = await connect(serverFor(second));
      await a.callTool({ name: 'srv_file_content', arguments: { path: 'x' } });
      await b.callTool({ name: 'srv_file_content', arguments: { path: 'y' } });
      expect(first).toHaveBeenCalledTimes(1);
      expect(second).toHaveBeenCalledTimes(1);
    },
  );

  it(
    'never sends a caller value for a fixed parameter',
    {
      meta: {
        harm: 'access',
        catches:
          'A caller sets a parameter that the server fixes for every call.',
      },
    },
    async () => {
      const transport = vi
        .fn<CatalogTransport>()
        .mockResolvedValue(reply({ path: 'a' }));
      const client = await connect(
        prepareCatalogMcpServer({
          ...base,
          tools: { fileContent: { fixed: { raw: '1' } } },
        })(transport),
      );
      const result = await client.callTool({
        name: 'srv_file_content',
        arguments: { path: 'a', raw: '0' },
      });
      // The published schema has no `raw`, so the SDK refuses the argument
      // before the call: the caller can't override a fixed value.
      expect(result.isError).toBe(true);
      expect(transport).not.toHaveBeenCalled();
    },
  );
});
