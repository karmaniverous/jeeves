import { describe, expect, it } from 'vitest';

import { CatalogClientError } from '../../catalog/clientError.js';
import { serviceApi } from './serviceApi.js';

describe('serviceApi failure text', () => {
  const { failure } = serviceApi();

  it(
    'removes the key URL-encoded too, as a 404 echoing the URL shows it (review S2)',
    {
      meta: {
        harm: 'secrets',
        catches:
          'An error that repeats the URL prints the key, because its encoded form differs from the key.',
      },
    },
    () => {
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
    },
  );
});
