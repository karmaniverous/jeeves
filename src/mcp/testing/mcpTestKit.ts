/**
 * Test helpers for `/mcp` on a Fastify app, without a socket: one raw
 * 2025-era JSON-RPC request through `app.inject`, its SSE result, and an MCP
 * client whose `fetch` is answered by `app.inject`. Public from
 * `/mcp/testing` (spec 5.16); core's own tests use it.
 *
 * @module
 */

import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';

import { MCP_PATH } from '../mcpPath.js';

/** Where and how {@link rpcTo} and {@link mcpClient} reach the endpoint. */
export interface McpRequestOptions {
  /** Headers sent with every request (e.g. `authorization`). */
  headers?: Record<string, string>;
  /** The endpoint's path, as registered (default `MCP_PATH`, `/mcp`). */
  path?: string;
}

/**
 * One 2025-era JSON-RPC request (no envelope), as stateless clients send.
 *
 * @param app - The app serving the MCP endpoint.
 * @param method - JSON-RPC method.
 * @param params - Its params.
 * @param options - Extra request headers and the endpoint's path.
 * @returns The injected response.
 */
export function rpcTo(
  app: FastifyInstance,
  method: string,
  params: Record<string, unknown> = {},
  { headers = {}, path = MCP_PATH }: McpRequestOptions = {},
): Promise<LightMyRequestResponse> {
  return app.inject({
    method: 'POST',
    url: path,
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...headers,
    },
    payload: { jsonrpc: '2.0', id: 1, method, params },
  });
}

/**
 * The JSON-RPC message of a 2025-era reply: one SSE `message` event.
 *
 * @param res - The injected response.
 * @returns The parsed message (`result` or `error`).
 */
export function messageOf(res: { body: string }): {
  /** The result, for a success. */
  result?: Record<string, unknown>;
  /** The error, for a failure. */
  error?: {
    /** JSON-RPC error code. */
    code: number;
    /** Error message. */
    message: string;
  };
} {
  const data = /^data: (.*)$/m.exec(res.body);
  if (!data) throw new Error(`no SSE data: ${res.body}`);
  return JSON.parse(data[1]) as ReturnType<typeof messageOf>;
}

/**
 * The JSON-RPC result of a 2025-era reply.
 *
 * @param res - The injected response.
 * @returns The result.
 */
export function resultOf(res: { body: string }): Record<string, unknown> {
  const { result } = messageOf(res);
  if (!result) throw new Error(`no result: ${res.body}`);
  return result;
}

/** A 2025-era `initialize`'s params (frozen: shared by every test). */
export const INITIALIZE = Object.freeze({
  /** The 2025-era revision. */
  protocolVersion: '2025-06-18',
  /** No client capabilities. */
  capabilities: Object.freeze({}),
  /** The client's name and version. */
  clientInfo: Object.freeze({
    /** Client name. */
    name: 'test',
    /** Client version. */
    version: '0',
  }),
});

/**
 * A `fetch` answered by `app.inject`, for the MCP client.
 *
 * @param app - The app serving `/mcp`.
 * @returns The fetch.
 */
export function injectFetchFor(
  app: FastifyInstance,
): (input: string | URL | Request, init?: RequestInit) => Promise<Response> {
  return async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const body = await request.text();
    const res = await app.inject({
      method: request.method as 'POST',
      url: url.pathname + url.search,
      headers: Object.fromEntries(request.headers),
      ...(body ? { payload: body } : {}),
    });
    return new Response(res.statusCode === 202 ? null : res.rawPayload, {
      status: res.statusCode,
      headers: res.headers as Record<string, string>,
    });
  };
}

/** Options of {@link mcpClient}: {@link McpRequestOptions} and the revision. */
export interface McpClientOptions extends McpRequestOptions {
  /** Pin the 2026-07-28 revision (default: 2025-era negotiation). */
  modern?: boolean;
}

/**
 * A connected MCP client over the endpoint.
 *
 * @param app - The app serving the MCP endpoint.
 * @param options - Headers, the endpoint's path and the revision.
 * @returns The client and its transport.
 */
export async function mcpClient(
  app: FastifyInstance,
  { headers = {}, path = MCP_PATH, modern = false }: McpClientOptions = {},
): Promise<{
  /** The connected client; `close()` it when done. */
  mcp: Client;
  /** Its transport. */
  transport: StreamableHTTPClientTransport;
}> {
  const mcp = new Client(
    { name: 'test', version: '0' },
    modern ? { versionNegotiation: { mode: { pin: '2026-07-28' } } } : {},
  );
  const transport = new StreamableHTTPClientTransport(
    new URL(path, 'http://localhost'),
    { fetch: injectFetchFor(app), requestInit: { headers } },
  );
  await mcp.connect(transport);
  return { mcp, transport };
}

/**
 * The text of a tool result's first content block.
 *
 * @param result - A tool result.
 * @returns Its text.
 */
export function textOf(
  result: Awaited<ReturnType<Client['callTool']>>,
): string {
  const block = result.content.at(0);
  if (block?.type !== 'text') throw new Error('no text content');
  return block.text;
}
