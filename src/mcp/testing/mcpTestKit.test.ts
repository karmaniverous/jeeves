/**
 * `/mcp/testing`'s helpers say what is wrong with a reply instead of
 * failing obscurely (spec 5.16, Q25a); their happy paths run in every
 * `registerMcpEndpoint` test.
 */
import type { Client } from '@modelcontextprotocol/client';
import { describe, expect, it } from 'vitest';

import { messageOf, resultOf, textOf } from './index.js';

type ToolResult = Awaited<ReturnType<Client['callTool']>>;

describe('messageOf', () => {
  it('parses the SSE data line', () => {
    const body =
      'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"a":1}}\n\n';
    expect(messageOf({ body })).toMatchObject({ result: { a: 1 } });
  });

  it('throws with the body when there is no SSE data', () => {
    expect(() => messageOf({ body: '{"plain":"json"}' })).toThrow(
      'no SSE data: {"plain":"json"}',
    );
  });
});

describe('resultOf', () => {
  it('throws with the body for an error reply', () => {
    const body =
      'data: {"jsonrpc":"2.0","id":1,"error":{"code":-32601,"message":"nope"}}\n';
    expect(() => resultOf({ body })).toThrow(/^no result: data: .*nope/);
  });
});

describe('textOf', () => {
  it('gives the first text block', () => {
    const result = {
      content: [
        { type: 'text', text: 'one' },
        { type: 'text', text: 'two' },
      ],
    } as ToolResult;
    expect(textOf(result)).toBe('one');
  });

  it('throws when the first block is not text', () => {
    const result = {
      content: [{ type: 'image', data: 'AA==', mimeType: 'image/png' }],
    } as ToolResult;
    expect(() => textOf(result)).toThrow('no text content');
  });
});
