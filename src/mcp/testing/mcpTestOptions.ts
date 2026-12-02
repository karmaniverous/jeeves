/**
 * Options of `/mcp/testing`'s `rpcTo` and `mcpClient`: Zod schemas, derived
 * types and validation. The schemas are strict, so an old positional call
 * passing headers where the options go throws instead of silently sending
 * no headers (`TypeError` naming the key).
 *
 * @module
 */

import { z } from 'zod';

import { MCP_PATH } from '../mcpPath.js';

const requestShape = {
  /** Headers sent with every request (e.g. `authorization`). */
  headers: z.record(z.string(), z.string()).optional(),
  /**
   * The endpoint's path, as registered; must start with `/` (default
   * `MCP_PATH`, `/mcp`).
   */
  path: z.string().startsWith('/').optional(),
};

const mcpRequestOptionsSchema = z.object(requestShape).strict();

const mcpClientOptionsSchema = z
  .object({
    ...requestShape,
    /** Pin the 2026-07-28 revision (default: 2025-era negotiation). */
    modern: z.boolean().optional(),
  })
  .strict();

/**
 * Where and how `rpcTo` and `mcpClient` reach the endpoint: `headers` and
 * `path`.
 *
 * @interface
 */
export type McpRequestOptions = z.infer<typeof mcpRequestOptionsSchema>;

/**
 * Options of `mcpClient`: {@link McpRequestOptions} and `modern`.
 *
 * @interface
 */
export type McpClientOptions = z.infer<typeof mcpClientOptionsSchema>;

/**
 * Validate options, filling in the defaults.
 *
 * @param fn - The helper's name, for the error.
 * @param keys - The option names, for the error.
 * @param schema - Its options schema.
 * @param options - The options as given.
 * @returns The parsed options.
 * @throws TypeError naming the invalid key.
 */
function parse<T extends z.ZodType>(
  fn: string,
  keys: string,
  schema: T,
  options: unknown,
): z.infer<T> {
  const parsed = schema.safeParse(options);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  throw new TypeError(
    `${fn}: ${issue.path.join('.') || '(options)'} ${issue.message} (the options are { ${keys} })`,
  );
}

/**
 * `rpcTo`'s options, defaults filled in.
 *
 * @param options - The options as given.
 * @returns Headers and path.
 * @throws TypeError naming the invalid key.
 */
export function requestOptions(options: McpRequestOptions = {}): {
  headers: Record<string, string>;
  path: string;
} {
  const { headers = {}, path = MCP_PATH } = parse(
    'rpcTo',
    'headers, path',
    mcpRequestOptionsSchema,
    options,
  );
  return { headers, path };
}

/**
 * `mcpClient`'s options, defaults filled in.
 *
 * @param options - The options as given.
 * @returns Headers, path and revision pin.
 * @throws TypeError naming the invalid key.
 */
export function clientOptions(options: McpClientOptions = {}): {
  headers: Record<string, string>;
  path: string;
  modern: boolean;
} {
  const {
    headers = {},
    path = MCP_PATH,
    modern = false,
  } = parse(
    'mcpClient',
    'headers, path, modern',
    mcpClientOptionsSchema,
    options,
  );
  return { headers, path, modern };
}
