import { describe, expect, it, vi } from 'vitest';

import { servedTextOf, wantsInstructions } from './mcpText.js';

describe('servedTextOf (review N2)', () => {
  it('returns the text stored for the request, and warns on a miss', () => {
    const warn = vi.fn();
    const log = { error: vi.fn(), warn };
    const served = new WeakMap<Request, { instructions?: string }>();
    const request = new Request('http://localhost/mcp');
    served.set(request, { instructions: 'Rules.' });
    expect(servedTextOf(served, request, log)).toEqual({
      instructions: 'Rules.',
    });
    expect(warn).not.toHaveBeenCalled();
    expect(
      servedTextOf(served, new Request('http://localhost/mcp'), log),
    ).toEqual({});
    expect(servedTextOf(served, undefined, log)).toEqual({});
    expect(warn).toHaveBeenCalledTimes(2);
  });
});

describe('wantsInstructions', () => {
  it.each([
    [{ method: 'initialize' }, true],
    [{ method: 'server/discover' }, true],
    [[{ method: 'ping' }, { method: 'initialize' }], true],
    [{ method: 'tools/list' }, false],
    [{ method: 'notifications/initialized' }, false],
    [[{ method: 'tools/call' }], false],
    [[null, 'initialize', 1], false],
    [{}, false],
    [null, false],
    [undefined, false],
    ['initialize', false],
  ])('%j -> %s', (body, expected) => {
    expect(wantsInstructions(body)).toBe(expected);
  });
});
