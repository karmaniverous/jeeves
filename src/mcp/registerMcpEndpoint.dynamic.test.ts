/**
 * A function-valued `instructions` on `/mcp` that throws (spec 5.5).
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
import { INITIALIZE, resultOf, rpcTo } from './testing/index.js';

const CATALOG = defineCatalog([
  {
    name: 'guide',
    method: 'GET',
    path: '/guide',
    description: 'The guide.',
    contentType: 'text/markdown',
    response: z.string(),
    auth: 'none',
    kind: 'read',
  },
]);

let app: FastifyInstance;
let errors: string[];

afterEach(async () => {
  await app.close();
});

/** An app with `/mcp`, its error log captured. */
async function build(
  options: Partial<McpEndpointOptions<typeof CATALOG>>,
): Promise<void> {
  errors = [];
  app = Fastify({ logger: false });
  vi.spyOn(app.log, 'error').mockImplementation(
    (_ctx: unknown, msg?: string) => {
      errors.push(String(msg));
    },
  );
  await registerCatalogRoutes(app, CATALOG, {
    guide: () => Promise.resolve({ status: 200, body: '' }),
  });
  registerMcpEndpoint(app, {
    name: 'acme',
    version: '1.0.0',
    catalog: CATALOG,
    prefix: 'acme',
    tools: { guide: true },
    authenticate: () => undefined,
    ...options,
  });
  await app.ready();
}

describe('function-valued instructions', () => {
  it(
    'logs a throwing function and serves initialize without instructions',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'Instructions that could not be made are left out without a log line, or stop every client from connecting.',
      },
    },
    async () => {
      await build({
        instructions: () => Promise.reject(new Error('part missing')),
      });
      const res = await rpcTo(app, 'initialize', INITIALIZE);
      expect(res.statusCode).toBe(200);
      expect(resultOf(res)).toHaveProperty('serverInfo');
      expect(resultOf(res)).not.toHaveProperty('instructions');
      expect(errors).toEqual(['MCP instructions failed; served without them']);
    },
  );
});
