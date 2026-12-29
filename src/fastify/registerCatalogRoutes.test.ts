import Fastify, { type FastifyInstance } from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { SERVER_ERROR_MESSAGE } from '../api/errorBody.js';
import { defineCatalog } from '../catalog/defineCatalog.js';
import { defineError } from './defineError.js';
import { registerCatalogRoutes } from './registerCatalogRoutes.js';

const catalog = defineCatalog([
  {
    name: 'createThing',
    method: 'POST',
    path: '/things',
    description: 'Create a thing.',
    query: z.object({ size: z.coerce.number().optional() }),
    body: z.object({ name: z.string() }),
    response: z.object({ id: z.string() }),
    auth: 'none',
    kind: 'write',
  },
]);

/**
 * An app whose `createThing` route is answered by `handler`.
 *
 * @param handler - The route's handler.
 * @param setup - Hooks to add before the routes.
 * @returns The app's logger, handler spy and a function that calls the route.
 */
async function serve(
  handler: () => Promise<{ status: 200; body: { id: string } }>,
  setup: (app: FastifyInstance) => void = () => undefined,
) {
  const logger = { warn: vi.fn(), error: vi.fn() };
  const createThing = vi.fn(handler);
  const app = Fastify({ logger: false });
  setup(app);
  await registerCatalogRoutes(app, catalog, { createThing }, { logger });
  const post = (url = '/things', payload: object = { name: 'n' }) =>
    app.inject({ method: 'POST', url, payload });
  return { logger, createThing, post };
}

const created = () =>
  Promise.resolve({ status: 200 as const, body: { id: '1' } });

/** Headers of another service's error; none may reach the client. */
const LEAKY_HEADERS = { 'retry-after': '5', 'set-cookie': 'upstream=secret' };

describe('registerCatalogRoutes', () => {
  it.each([
    ['body', '/things', { name: 1 }],
    ['query', '/things?size=abc', { name: 'n' }],
  ])(
    'refuses a request whose %s breaks the schema',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'A request that breaks its schema still reaches the handler that writes.',
      },
    },
    async (_slot, url, payload) => {
      const { createThing, post } = await serve(created);
      expect((await post(url, payload)).statusCode).toBe(400);
      expect(createThing).not.toHaveBeenCalled();
    },
  );

  it(
    'strips keys that the response schema does not name',
    {
      meta: {
        harm: 'secrets',
        catches:
          'A handler that returns more than its schema names sends the rest, such as a key, to the caller.',
      },
    },
    async () => {
      const body = { id: '1', key: 's3cr3t' };
      const { post } = await serve(() =>
        Promise.resolve({ status: 200, body }),
      );
      expect((await post()).json()).toEqual({ id: '1' });
    },
  );
});

describe('registerCatalogRoutes: thrown errors', () => {
  it(
    'keeps the message of a defineError error, but only the allowed headers',
    {
      meta: {
        harm: 'secrets',
        catches:
          "A deliberate error passes on a header that it must not, such as another service's cookie.",
      },
    },
    async () => {
      const error = Object.assign(
        new (defineError('ACME_BUSY', 'Busy; retry', 503))(),
        { headers: LEAKY_HEADERS },
      );
      const { logger, post } = await serve(() => Promise.reject(error));
      const res = await post();
      expect(res.json()).toEqual({
        statusCode: 503,
        code: 'ACME_BUSY',
        error: 'Service Unavailable',
        message: 'Busy; retry',
      });
      expect(res.headers['retry-after']).toBe('5');
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(logger.error).toHaveBeenCalledOnce();
    },
  );

  it(
    'answers 500 for a deliberate error with a success status',
    {
      meta: {
        harm: 'silent-failure',
        catches: 'An error thrown with status 200 is answered as a success.',
      },
    },
    async () => {
      const error = Object.assign(new (defineError('ACME_ODD', 'Odd', 500))(), {
        statusCode: 200,
      });
      const { post } = await serve(() => Promise.reject(error));
      expect((await post()).statusCode).toBe(500);
    },
  );

  it.each([
    ['a plain Error', new Error('secret detail')],
    [
      "another service's 404 with headers",
      Object.assign(new Error('Collection acme missing'), {
        status: 404,
        statusCode: 404,
        code: 'UND_ERR_RESPONSE_STATUS_CODE',
        headers: LEAKY_HEADERS,
      }),
    ],
    [
      "Fastify's own 5xx",
      Object.assign(new Error('Attempted to send payload of invalid type'), {
        code: 'FST_ERR_REP_INVALID_PAYLOAD_TYPE',
        statusCode: 500,
      }),
    ],
  ])(
    'masks and logs %s',
    {
      meta: {
        harm: 'secrets',
        catches:
          'An error from a library or another service sends its message, code or headers to the caller, or is not logged.',
      },
    },
    async (_label, thrown) => {
      const { logger, post } = await serve(() => Promise.reject(thrown));
      const res = await post();
      expect(res.json()).toEqual({
        statusCode: 500,
        error: 'Internal Server Error',
        message: SERVER_ERROR_MESSAGE,
      });
      for (const name of Object.keys(LEAKY_HEADERS))
        expect(res.headers[name]).toBeUndefined();
      expect(logger.error).toHaveBeenCalledExactlyOnceWith(
        { err: thrown },
        'Error reply masked',
      );
    },
  );
});

describe('registerCatalogRoutes: replies of hooks', () => {
  it.each([
    ['string', 'db at 10.0.0.5 down'],
    ['Buffer', Buffer.from('db at 10.0.0.5 down')],
  ])(
    'masks and logs a %s sent with a 5xx',
    {
      meta: {
        harm: 'secrets',
        catches:
          'A hook that sends the text of an error with a 5xx sends it to the caller.',
      },
    },
    async (_type, payload) => {
      const { logger, post } = await serve(created, (app) => {
        app.addHook('onRequest', async (_request, reply) => {
          await reply.status(503).send(payload);
        });
      });
      expect((await post()).json()).toEqual({
        statusCode: 503,
        error: 'Service Unavailable',
        message: SERVER_ERROR_MESSAGE,
      });
      expect(logger.error).toHaveBeenCalledWith(
        { statusCode: 503, code: undefined, message: 'db at 10.0.0.5 down' },
        'Error reply masked',
      );
    },
  );

  it(
    'masks the error of a hook that fails while the reply is sent',
    {
      meta: {
        harm: 'secrets',
        catches:
          "Fastify's own fallback sends the message of a failing hook to the caller.",
      },
    },
    async () => {
      const { logger, post } = await serve(created, (app) => {
        app.addHook('onSend', () =>
          Promise.reject(
            Object.assign(new Error('internal host db.internal'), {
              statusCode: 502,
            }),
          ),
        );
      });
      const res = await post();
      expect(res.json()).toEqual({
        statusCode: 502,
        error: 'Bad Gateway',
        message: SERVER_ERROR_MESSAGE,
      });
      expect(logger.error).toHaveBeenCalled();
    },
  );
});
