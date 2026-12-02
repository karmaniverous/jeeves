/**
 * `/mcp/testing`'s helpers say what is wrong with a reply instead of
 * failing obscurely (spec 5.16, Q25a); their happy paths run in every
 * `registerMcpEndpoint` test.
 */
import type { Client } from '@modelcontextprotocol/client';
import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { defineCatalog } from '../../catalog/defineCatalog.js';
import { registerCatalogRoutes } from '../../fastify/registerCatalogRoutes.js';
import { registerMcpEndpoint } from '../registerMcpEndpoint.js';
import {
  INITIALIZE,
  mcpClient,
  type McpClientOptions,
  type McpRequestOptions,
  messageOf,
  resultOf,
  rpcTo,
  textOf,
} from './index.js';

type ToolResult = Awaited<ReturnType<Client['callTool']>>;

describe('messageOf', () => {
  it('parses the SSE data line', () => {
    const body =
      'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"a":1}}\n\n';
    expect(messageOf({ body })).toMatchObject({ result: { a: 1 } });
  });

  it('throws with the body when there is no SSE data', () => {
    expect(() => messageOf({ body: '{"plain":"json"}' })).toThrow(
      'no SSE data: {"plain":"json"}',
    );
  });
});

describe('resultOf', () => {
  it('throws with the body for an error reply', () => {
    const body =
      'data: {"jsonrpc":"2.0","id":1,"error":{"code":-32601,"message":"nope"}}\n';
    expect(() => resultOf({ body })).toThrow(/^no result: data: .*nope/);
  });
});

describe('INITIALIZE', () => {
  it('is frozen, so no test can change it for the next', () => {
    expect(Object.isFrozen(INITIALIZE)).toBe(true);
    expect(Object.isFrozen(INITIALIZE.clientInfo)).toBe(true);
    expect(Object.isFrozen(INITIALIZE.capabilities)).toBe(true);
  });
});

describe('mcpClient', () => {
  it('reaches an endpoint registered on another path', async () => {
    const catalog = defineCatalog([
      {
        name: 'ping',
        method: 'GET',
        path: '/ping',
        description: 'Ping.',
        response: z.object({ ok: z.boolean() }),
        auth: 'none',
        kind: 'read',
      },
    ]);
    const app = Fastify();
    await registerCatalogRoutes(app, catalog, {
      ping: () => Promise.resolve({ status: 200, body: { ok: true } }),
    });
    registerMcpEndpoint(app, {
      name: 'probe',
      version: '1.0.0',
      catalog,
      prefix: 'probe',
      tools: { ping: true },
      authenticate: () => undefined,
      path: '/custom/mcp',
    });
    const init = await rpcTo(app, 'initialize', INITIALIZE, {
      path: '/custom/mcp',
    });
    expect(resultOf(init)).toHaveProperty('serverInfo');
    const { mcp } = await mcpClient(app, { path: '/custom/mcp' });
    const result = await mcp.callTool({ name: 'probe_ping', arguments: {} });
    expect(JSON.parse(textOf(result))).toEqual({ ok: true });
    await mcp.close();
    await app.close();
  });
});

describe('options', () => {
  const app = Fastify();
  const headers: Record<string, string> = { authorization: 'Bearer k' };

  it('rpcTo refuses headers passed where the options go (0.12-style calls)', () => {
    expect(() =>
      rpcTo(app, 'tools/list', {}, headers as McpRequestOptions),
    ).toThrow(
      new TypeError(
        'rpcTo: (options) Unrecognized key: "authorization" (the options are { headers, path })',
      ),
    );
  });

  it('mcpClient refuses them too, and a path not starting with /', async () => {
    await expect(mcpClient(app, headers as McpClientOptions)).rejects.toThrow(
      /^mcpClient: \(options\) Unrecognized key: "authorization" \(the options are \{ headers, path, modern \}\)$/,
    );
    await expect(mcpClient(app, { path: 'mcp' })).rejects.toThrow(
      /^mcpClient: path /,
    );
  });
});

describe('textOf', () => {
  it('gives the first text block', () => {
    const result = {
      content: [
        { type: 'text', text: 'one' },
        { type: 'text', text: 'two' },
      ],
    } as ToolResult;
    expect(textOf(result)).toBe('one');
  });

  it('throws when the first block is not text', () => {
    const result = {
      content: [{ type: 'image', data: 'AA==', mimeType: 'image/png' }],
    } as ToolResult;
    expect(() => textOf(result)).toThrow('no text content');
  });

  it('throws the same for an empty result', () => {
    expect(() => textOf({ content: [] })).toThrow('no text content');
  });
});
