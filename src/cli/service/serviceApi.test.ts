import { describe, expect, it, vi } from 'vitest';

import { CatalogClientError } from '../../catalog/clientError.js';
import { apiKeyEnv, serviceApi } from './serviceApi.js';

describe('apiKeyEnv', () => {
  it.each([
    ['watcher', 'JEEVES_WATCHER_API_KEY'],
    ['server', 'JEEVES_SERVER_API_KEY'],
    ['my-thing.v2', 'JEEVES_MY_THING_V2_API_KEY'],
    ['my--thing', 'JEEVES_MY_THING_API_KEY'],
  ])('%s -> %s', (name, env) => {
    expect(apiKeyEnv(name)).toBe(env);
  });
});

describe('serviceApi failure text', () => {
  const { failure } = serviceApi('watcher');

  it.each([
    [new Error('boom k1'), 'boom <redacted>'],
    ['plain', 'plain'],
    [
      new CatalogClientError('config request failed', { status: 0 }),
      'config request failed',
    ],
    [
      new CatalogClientError('config request failed', {
        status: 0,
        cause: new Error('ECONNREFUSED'),
      }),
      'config request failed: ECONNREFUSED',
    ],
    [
      new CatalogClientError('Bad gateway', {
        status: 502,
        body: { statusCode: 502, error: 'HTTP 502', message: 'Bad gateway' },
      }),
      'HTTP 502: Bad gateway',
    ],
    [
      new CatalogClientError('No k1', {
        status: 401,
        body: {
          statusCode: 401,
          error: 'Unauthorized',
          message: 'No k1',
          code: 'X_NO',
        },
      }),
      'HTTP 401 X_NO: No <redacted>',
    ],
  ])('%s', (err, text) => {
    expect(failure(err, 'k1')).toBe(text);
  });

  it('removes the key URL-encoded too, as a 404 echoing the URL shows it (review S2)', () => {
    const key = 'a+b/c= d';
    const echoed = new CatalogClientError(
      `Route GET:/config?key=${encodeURIComponent(key)} not found; form ${new URLSearchParams({ k: key }).toString()}`,
      {
        status: 404,
        body: { statusCode: 404, error: 'Not Found', message: 'x' },
      },
    );
    const text = failure(echoed, key);
    expect(text).not.toContain(encodeURIComponent(key));
    expect(text).not.toContain('a%2Bb%2Fc%3D+d');
    expect(text).toBe(
      'HTTP 404: Route GET:/config?key=<redacted> not found; form k=<redacted>',
    );
  });

  it('removes nothing without a key', () => {
    expect(failure(new Error('k1'))).toBe('k1');
  });
});

describe('serviceApi bare calls', () => {
  it('queries /config without a query string when no path is given', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}', { status: 200 }));
    await serviceApi('watcher').call('1', { entry: 'config' });
    expect(fetch.mock.calls[0][0]).toBe('http://127.0.0.1:1/config');
    fetch.mockRestore();
  });
});
