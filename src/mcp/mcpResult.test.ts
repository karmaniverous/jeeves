/**
 * MCP result mapping, one test per row of the spec 0.12.0 §5.2 Results
 * table (Decision 98, #175).
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { toolResultFromResponse } from '../catalog/catalogTool.js';
import type { CatalogResponse } from '../catalog/httpTransport.js';
import type { CatalogEntry } from '../catalog/types.js';
import {
  DEFAULT_MAX_IMAGE_BYTES,
  mcpResultFromResponse,
  toCallToolResult,
} from './mcpResult.js';

const entryOf = (contentType?: string): CatalogEntry => ({
  name: 'thing',
  method: 'GET',
  path: '/thing',
  description: 'A thing.',
  response: contentType ? z.instanceof(Uint8Array) : z.object({}),
  ...(contentType ? { contentType } : {}),
  auth: 'none',
  kind: 'read',
});

const respond = (
  body: string | Uint8Array,
  contentType: string,
  status = 200,
): CatalogResponse =>
  new Response(body, { status, headers: { 'content-type': contentType } });

/** What a plugin tool gets for the same entry and response, as MCP. */
const asPlugin = async (
  contentType: string | undefined,
  res: CatalogResponse,
) => toCallToolResult(await toolResultFromResponse(entryOf(contentType), res));

const map = (
  contentType: string | undefined,
  res: CatalogResponse,
  max = DEFAULT_MAX_IMAGE_BYTES,
) => mcpResultFromResponse(entryOf(contentType), res, max);

describe('mcpResultFromResponse (spec 5.2 Results)', () => {
  it(
    'maps a non-2xx as plugin tools do',
    {
      meta: {
        harm: 'silent-failure',
        catches: 'A failed call is given to the agent as a success.',
      },
    },
    async () => {
      const result = await map('image/png', respond('nope', 'text/plain', 404));
      expect(result.isError).toBe(true);
      expect(result).toEqual(
        await asPlugin('image/png', respond('nope', 'text/plain', 404)),
      );
    },
  );
});
