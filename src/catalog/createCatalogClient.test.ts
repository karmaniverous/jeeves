import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { CatalogClientError } from './clientError.js';
import { createCatalogClient } from './createCatalogClient.js';
import { defineCatalog } from './defineCatalog.js';

/** Await a rejection and return the CatalogClientError. */
async function failure(promise: Promise<unknown>): Promise<CatalogClientError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(CatalogClientError);
    return error as CatalogClientError;
  }
  throw new Error('expected a rejection');
}

describe('createCatalogClient with a fetch spy', () => {
  const catalog = defineCatalog([
    {
      name: 'open',
      method: 'GET',
      path: '/open',
      description: 'Open.',
      response: z.object({ ok: z.boolean() }),
      auth: 'none',
      kind: 'read',
    },
  ]);

  /** A fetch spy answering every call with `body` at `status`. */
  const spy = (body = '{"ok":true}', status = 200) =>
    vi.fn<typeof fetch>(() => Promise.resolve(new Response(body, { status })));

  it(
    'treats an unfollowed 3xx as an error',
    {
      meta: {
        harm: 'silent-failure',
        catches: 'A call that was redirected instead of done counts as done.',
      },
    },
    async () => {
      const client = createCatalogClient(catalog, {
        baseUrl: 'http://svc',
        fetch: spy('Found', 302),
      });
      const error = await failure(client.open({}));
      expect(error.status).toBe(302);
      expect(error.body).toEqual({
        statusCode: 302,
        error: 'HTTP 302',
        message: 'Found',
      });
    },
  );

  it(
    'aborts after timeoutMs, default 120000',
    {
      meta: {
        harm: 'outage',
        catches: 'A service that never answers holds the caller forever.',
      },
    },
    async () => {
      const timeout = vi.spyOn(AbortSignal, 'timeout');
      const hang = vi.fn(
        (_input: Parameters<typeof fetch>[0], init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(init.signal?.reason as Error);
            });
          }),
      );
      const error = await failure(
        createCatalogClient(catalog, {
          baseUrl: 'http://svc',
          fetch: hang,
          timeoutMs: 20,
        }).open({}),
      );
      expect(error.status).toBe(0);
      expect((error.cause as Error).name).toBe('TimeoutError');
      expect(timeout).toHaveBeenLastCalledWith(20);
      await createCatalogClient(catalog, {
        baseUrl: 'http://svc',
        fetch: spy(),
      }).open({});
      expect(timeout).toHaveBeenLastCalledWith(120_000);
      timeout.mockRestore();
    },
  );
});
