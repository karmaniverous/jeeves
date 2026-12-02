import { describe, expect, it } from 'vitest';

import { wantsInstructions } from './mcpText.js';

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
