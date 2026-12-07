/**
 * The MCP endpoint on a component's Fastify app (#136).
 *
 * @remarks
 * Streamable HTTP, stateless: `createMcpHandler` serves the 2026-07-28
 * revision (a JSON response: tools send no notifications) and falls back to
 * stateless 2025-era serving (a one-event SSE response), with one server per
 * request from definitions built once ({@link prepareCatalogMcpServer}).
 * Requests whose `Origin` is not allowed are refused with `403` (DNS
 * rebinding); a request without `Origin` (a non-browser client) passes, and
 * `allowedOrigins: '*'` turns the check off (for a bearer-only endpoint). The
 * component's required `authenticate` then decides who may use the endpoint
 * at all. Each tool call is a new request to the app's own routes
 * ({@link injectTransport}), checked by the routes' own auth again, carrying
 * only the caller's credential headers that the selected tools declare
 * (`authorization` and named headers, never cookies), or the
 * `credentialHeaders` subset (Decisions 95, 96, 105). `instructions` and
 * `skill.text` may be functions, resolved per request (spec 5.5).
 *
 * @module
 */

import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';

import {
  createMcpHandler,
  localhostAllowedOrigins,
  originValidationResponse,
} from '@modelcontextprotocol/server';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import type { Catalog } from '../catalog/types.js';
import {
  type CatalogMcpContent,
  prepareServerFactory,
  type ServedText,
} from './catalogMcpServer.js';
import { injectTransport } from './injectTransport.js';
import { endpointCredentialHeaders } from './mcpCredentials.js';
import { MCP_PATH } from './mcpPath.js';
import {
  type McpEndpointSkill,
  type McpText,
  servedTextFor,
  servedTextOf,
} from './mcpText.js';

/**
 * The component's front-door check for the endpoint (spec 5.5): called with
 * every `/mcp` request after the origin check; throw to refuse. The error
 * reaches the app's error handler like any route error (with
 * `registerErrorHandlers`, a `defineError` error keeps its status, code and
 * message).
 */
export type McpAuthenticate = (request: FastifyRequest) => void | Promise<void>;

/** Options for {@link registerMcpEndpoint}. */
export interface McpEndpointOptions<C extends Catalog = Catalog> extends Omit<
  CatalogMcpContent<C>,
  'instructions' | 'skill'
> {
  /**
   * Always-on rules, sent as the server `instructions`: a string, or a
   * function resolved only for a request whose response carries them
   * (`initialize`, and `server/discover` in the 2026-07-28 revision). A
   * function that throws is logged and the request is served without
   * instructions.
   */
  instructions?: McpText;
  /**
   * The component skill, served as a `text/markdown` resource. `text` may be
   * a function, resolved on each read; if it throws, the error is logged and
   * the read answers "resource not found".
   */
  skill?: McpEndpointSkill;
  /**
   * The caller headers forwarded to each tool call (lower-case); default
   * every credential header the selected tools' entries declare. Each name
   * must be one of those; `cookie` never is; `[]` forwards nothing. A wrong
   * name throws at registration.
   */
  credentialHeaders?: readonly string[];
  /**
   * Who may use the endpoint at all (required, so no component ships an
   * unprotected `/mcp` by omission). Tool calls are checked again by the
   * routes they reach.
   */
  authenticate: McpAuthenticate;
  /**
   * Largest `/mcp` request body, in bytes; default the app's `bodyLimit`.
   * Tool arguments travel in this body: raise it (and the target entry's own
   * `bodyLimit`) for tools that take large inputs.
   */
  bodyLimit?: number;
  /** Endpoint path; default `/mcp`. */
  path?: string;
  /**
   * Origin hostnames allowed to call the endpoint (no scheme or port, as
   * `validateOriginHeader` takes them), or `'*'` for any origin (no `Origin`
   * check at all); default the localhost ones.
   *
   * @remarks
   * The check guards an endpoint trusted for where it listens (DNS
   * rebinding). `'*'` is safe only when `authenticate` requires a credential
   * the browser doesn't attach by itself (a bearer token, never a cookie)
   * and any CORS the app sends doesn't allow credentials: a hostile page
   * then has nothing to borrow. Use it for a public endpoint that
   * browser-hosted clients, whose origins can't be listed, must reach.
   */
  allowedOrigins?: string[] | '*';
}

/**
 * The named headers a request carries.
 *
 * @param headers - Request headers.
 * @param names - Lowercase header names.
 * @returns The present ones.
 */
function pick(headers: Headers, names: string[]): Record<string, string> {
  const picked: Record<string, string> = {};
  for (const name of names) {
    const value = headers.get(name);
    if (value !== null) picked[name] = value;
  }
  return picked;
}

/** Headers that describe the original body, which the web request does not carry. */
const BODY_HEADERS = new Set(['content-length', 'transfer-encoding']);

/**
 * The Fastify request as a web-standard one, without its body (passed
 * pre-parsed), aborted when the client goes away.
 *
 * @param request - Fastify request.
 * @param reply - Its reply.
 * @returns The web request.
 */
function toWebRequest(request: FastifyRequest, reply: FastifyReply): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (value === undefined || BODY_HEADERS.has(name)) continue;
    for (const item of Array.isArray(value) ? value : [value])
      headers.append(name, item);
  }
  const controller = new AbortController();
  reply.raw.once('close', () => {
    if (!reply.raw.writableFinished) controller.abort();
  });
  return new Request(new URL(request.url, 'http://localhost'), {
    method: request.method,
    headers,
    signal: controller.signal,
  });
}

/**
 * Send a web-standard response through the Fastify reply.
 *
 * @param reply - Fastify reply.
 * @param res - Web response.
 * @returns The reply.
 */
function send(reply: FastifyReply, res: Response): FastifyReply {
  reply.code(res.status);
  res.headers.forEach((value, name) => {
    void reply.header(name, value);
  });
  return reply.send(
    res.body
      ? Readable.fromWeb(res.body as NodeReadableStream<Uint8Array>)
      : null,
  );
}

/**
 * Register the MCP endpoint (`GET`, `POST` and `DELETE` on `path`) on a
 * component's app.
 *
 * @remarks
 * Order per request: origin check (`403`; none with `allowedOrigins: '*'`),
 * then `authenticate`, then the MCP handler. A tool call to an entry the
 * caller may not use gets the route's own `401`/`403` as an error result.
 * Register it where a scoped hook that refuses non-catalog routes doesn't
 * cover it.
 *
 * @param app - The component's Fastify app (its routes and hooks registered).
 * @param options - Server content, tool selection, `authenticate`, path,
 *   allowed origins, body limit and credential headers.
 * @throws Error at registration for an invalid tool selection or
 *   `credentialHeaders`, or an `allowedOrigins` string other than `'*'`.
 */
export function registerMcpEndpoint<C extends Catalog>(
  app: FastifyInstance,
  options: McpEndpointOptions<C>,
): void {
  const {
    path = MCP_PATH,
    allowedOrigins = localhostAllowedOrigins(),
    authenticate,
    bodyLimit,
    credentialHeaders,
    instructions,
    skill,
    ...content
  } = options;
  // A bare hostname string (from JavaScript; the type admits only '*')
  // would reach the SDK's `includes`, a substring match: refuse it.
  const origins: unknown = allowedOrigins;
  if (typeof origins === 'string' && origins !== '*')
    throw new Error(
      `registerMcpEndpoint: allowedOrigins must be '*' or a list of hostnames, not the string "${origins}".`,
    );
  // Built and checked once: a configuration mistake throws here, at
  // registration (spec 5.2, Decision 94). Tools first, so a wrong tool
  // name is reported before a credentialHeaders mistake it causes.
  const serverFor = prepareServerFactory(content);
  const credentials = endpointCredentialHeaders(
    content.catalog,
    content.tools,
    credentialHeaders,
  );
  // This request's resolved text, keyed by the web request: SDK 2.4 hands
  // the Request given to `fetch` back to the factory as `requestInfo`
  // (both eras; it never clones it when `parsedBody` is passed).
  const served = new WeakMap<Request, ServedText>();

  const handler = createMcpHandler(
    ({ requestInfo }) =>
      serverFor(
        injectTransport(
          app,
          requestInfo ? pick(requestInfo.headers, credentials) : {},
        ),
        servedTextOf(served, requestInfo, app.log),
      ),
    {
      onerror: (error) => {
        app.log.error({ err: error }, 'MCP request failed');
      },
    },
  );

  app.route({
    method: ['GET', 'POST', 'DELETE'],
    url: path,
    ...(bodyLimit !== undefined ? { bodyLimit } : {}),
    handler: async (request, reply) => {
      const webRequest = toWebRequest(request, reply);
      const refused =
        allowedOrigins === '*'
          ? undefined
          : originValidationResponse(webRequest, allowedOrigins);
      if (refused) return send(reply, refused);
      await authenticate(request);
      served.set(
        webRequest,
        await servedTextFor(request.body, instructions, skill, app.log),
      );
      const res = await handler.fetch(
        webRequest,
        request.body === undefined ? {} : { parsedBody: request.body },
      );
      return send(reply, res);
    },
  });
}
