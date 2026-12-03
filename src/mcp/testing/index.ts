/**
 * `@karmaniverous/jeeves/mcp/testing` entry point (spec 5.16, Q25a).
 *
 * @remarks
 * Helpers for testing a component's `/mcp` endpoint on its Fastify app
 * without a socket: raw 2025-era JSON-RPC requests through `app.inject`
 * (`rpcTo`, `messageOf`, `resultOf`, `INITIALIZE`), and a real MCP client
 * whose `fetch` is answered by `app.inject` (`injectFetchFor`, `mcpClient`,
 * `textOf`). Needs `fastify` and `@modelcontextprotocol/client` (an optional
 * peer, same major as `@modelcontextprotocol/server`); not browser-safe.
 *
 * @packageDocumentation
 */

export {
  INITIALIZE,
  injectFetchFor,
  mcpClient,
  messageOf,
  resultOf,
  rpcTo,
  textOf,
} from './mcpTestKit.js';
export type { McpClientOptions, McpRequestOptions } from './mcpTestOptions.js';
