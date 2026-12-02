import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { defineCatalog } from '../catalog/defineCatalog.js';
import {
  credentialHeaderNames,
  endpointCredentialHeaders,
} from './mcpCredentials.js';

/** A GET entry with the given auth. */
const entry = <A>(name: string, auth: A) => ({
  name,
  method: 'GET' as const,
  path: `/${name}`,
  description: `${name}.`,
  response: z.object({}),
  auth,
  kind: 'read' as const,
});

const CATALOG = defineCatalog([
  entry('open', 'none' as const),
  entry('bearerTool', { schemes: [{ in: 'bearer' as const }] }),
  entry('both', {
    schemes: [
      { in: 'bearer' as const },
      { in: 'header' as const, name: 'X-Tool-Key' },
    ],
  }),
  // A non-tool route (jeeves-server's key exchange) declaring X-API-Key.
  entry('exchange', {
    schemes: [{ in: 'header' as const, name: 'X-API-Key' }],
  }),
]);

describe('credentialHeaderNames', () => {
  it('names the bearer and header scheme headers, lowercased, never a cookie or query', () => {
    const catalog = defineCatalog([
      entry('bearer', {
        schemes: [
          { in: 'bearer' as const },
          { in: 'cookie' as const, name: 's' },
        ],
      }),
      entry('keyed', {
        schemes: [
          { in: 'header' as const, name: 'X-Api-Key' },
          { in: 'header' as const, name: 'Cookie' },
          { in: 'cookie' as const, name: 'session' },
          { in: 'query' as const, name: 'key' },
        ],
      }),
    ]);

    expect(credentialHeaderNames(catalog)).toEqual([
      'authorization',
      'x-api-key',
    ]);
  });
});

describe('endpointCredentialHeaders', () => {
  it('derives the headers from the selected tools only', () => {
    expect(
      endpointCredentialHeaders(CATALOG, { open: true, bearerTool: true }),
    ).toEqual(['authorization']);
    expect(endpointCredentialHeaders(CATALOG, { both: {} })).toEqual([
      'authorization',
      'x-tool-key',
    ]);
    expect(endpointCredentialHeaders(CATALOG, { open: true })).toEqual([]);
  });

  it('skips entries whose selection is undefined', () => {
    expect(
      endpointCredentialHeaders(CATALOG, {
        bearerTool: true,
        exchange: undefined,
      }),
    ).toEqual(['authorization']);
  });

  it('narrows to the override, sorted and without duplicates', () => {
    expect(
      endpointCredentialHeaders(CATALOG, { both: true }, [
        'x-tool-key',
        'x-tool-key',
      ]),
    ).toEqual(['x-tool-key']);
    expect(endpointCredentialHeaders(CATALOG, { both: true }, [])).toEqual([]);
  });

  it.each([
    [
      ['x-api-key'],
      /"x-api-key" is not a credential header of the selected tools \(authorization, x-tool-key\)/,
    ],
    [['Authorization'], /"Authorization" is not .*lower-case/],
    [['cookie'], /a cookie is never forwarded/],
    [['Cookie'], /a cookie is never forwarded/],
  ])('throws for %j', (override, message) => {
    expect(() =>
      endpointCredentialHeaders(CATALOG, { both: true }, override),
    ).toThrow(message);
  });

  it('names "none" when the selected tools declare no header', () => {
    expect(() =>
      endpointCredentialHeaders(CATALOG, { open: true }, ['authorization']),
    ).toThrow(/selected tools \(none\)/);
  });
});
