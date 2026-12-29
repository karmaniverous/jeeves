import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchJson, postJson } from './http.js';

describe('fetchJson', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it(
    'throws on non-OK response',
    {
      meta: {
        harm: 'silent-failure',
        catches: "A service's error reply is used as if it were the answer.",
      },
    },
    async () => {
      vi.mocked(fetch).mockResolvedValue(
        new Response('Not found', { status: 404 }),
      );

      await expect(fetchJson('http://localhost:1234/missing')).rejects.toThrow(
        'HTTP 404: Not found',
      );
    },
  );

  it(
    'rejects when a service never answers within timeoutMs',
    {
      meta: {
        harm: 'outage',
        catches: 'A service that never answers holds the caller forever.',
      },
    },
    async () => {
      vi.mocked(fetch).mockImplementation(
        (_url: string | URL | Request, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(init.signal?.reason as Error);
            });
          }),
      );

      await expect(
        fetchJson('http://localhost:1234/stalled', undefined, {
          timeoutMs: 20,
        }),
      ).rejects.toThrow(/timed out|aborted/i);
    },
  );
});

describe('postJson', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it(
    'throws on non-OK POST response',
    {
      meta: {
        harm: 'silent-failure',
        catches: 'A refused change counts as done.',
      },
    },
    async () => {
      vi.mocked(fetch).mockResolvedValue(
        new Response('Internal Server Error', { status: 500 }),
      );

      await expect(
        postJson('http://localhost:1234/api', { data: 1 }),
      ).rejects.toThrow('HTTP 500: Internal Server Error');
    },
  );
});
