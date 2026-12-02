/**
 * The AGENTS and SOUL blocks `jeeves install` renders are byte-identical to
 * 0.12.0's (spec 5.1): the fixtures were written by 0.12.0's `.md` loader,
 * before `markdownPlugin` replaced it.
 *
 * @module
 */

import { describe, expect, it } from 'vitest';

import { renderPlatformContent } from './renderPlatformContent.js';

const rendered = renderPlatformContent({
  version: '0.12.0',
  now: new Date('2026-11-29T00:00:00.000Z'),
});

describe('rendered platform blocks', () => {
  it.each(['soul', 'agents'] as const)(
    '%s block matches 0.12.0 byte for byte',
    async (id) => {
      await expect(rendered.sections[id].block).toMatchFileSnapshot(
        `./fixtures/${id}-block-0.12.0.txt`,
      );
    },
  );
});
