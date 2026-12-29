import { describe, expect, it } from 'vitest';

import { PLATFORM_SECTION_BUDGETS } from './budgets.js';
import { renderPlatformContent } from './renderPlatformContent.js';

// Realistic stamp: a long version string and a full ISO timestamp.
const { sections } = renderPlatformContent({
  version: '10.10.10-rc.10',
  now: new Date('2026-09-25T08:39:31.418Z'),
});

describe('platform content budgets', () => {
  it(
    'each rendered block fits its budget',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          "A managed block outgrows its share of OpenClaw's limit per file, which then cuts off rules without a word.",
      },
    },
    () => {
      expect(sections.soul.block.length).toBeLessThanOrEqual(
        PLATFORM_SECTION_BUDGETS.soul,
      );
      expect(sections.agents.block.length).toBeLessThanOrEqual(
        PLATFORM_SECTION_BUDGETS.agents,
      );
    },
  );
});
