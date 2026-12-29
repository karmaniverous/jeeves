import { describe, expect, it } from 'vitest';

import {
  evaluateToolOrderPatch,
  TOOL_ORDER_INSERT_BEFORE,
  TOOL_ORDER_TOOLS_TO_INSERT,
} from './toolOrderPatch.js';

/** Some tool names as written in the pristine OpenClaw 2026.9.6 toolOrder. */
const PRISTINE_TOKENS = [
  '"read"',
  '"apply_patch"',
  '"grep"',
  '"find"',
  'AUTOMATIONS_TOOL_NAME',
  '"view_image"',
];
const arrayOf = (tokens: readonly string[]): string =>
  `const toolOrder = [\n${tokens.map((t) => `\t\t${t}`).join(',\n')}\n\t]`;

/**
 * Shaped like dist/system-prompt-params-DdCWVctq.mjs (2026.9.6): the
 * array sits inside a function body between tool summaries and its use.
 */
const PRISTINE = [
  '\t\timage_generate: "Generate/edit images"',
  '\t};',
  `\t${arrayOf(PRISTINE_TOKENS)};`,
  '\tconst resolveToolName = (normalized) => visibleTools.get(normalized) ?? normalized;',
  '',
].join('\n');

describe('evaluateToolOrderPatch against the pristine 2026.9.6 shape', () => {
  it(
    'inserts watcher tools before grep and changes nothing else',
    {
      meta: {
        harm: 'outage',
        catches:
          "The patch damages OpenClaw's list of tools, so the gateway fails to start.",
      },
    },
    () => {
      const r = evaluateToolOrderPatch(
        PRISTINE,
        TOOL_ORDER_TOOLS_TO_INSERT,
        TOOL_ORDER_INSERT_BEFORE,
      );
      expect(r.status).toBe('patch');
      if (r.status !== 'patch') return;
      const grep = PRISTINE_TOKENS.indexOf('"grep"');
      const expected = [
        ...PRISTINE_TOKENS.slice(0, grep),
        '"watcher_search"',
        '"watcher_scan"',
        ...PRISTINE_TOKENS.slice(grep),
      ];
      expect(r.after).toBe(arrayOf(expected));
      expect(r.content).toBe(
        PRISTINE.replace(arrayOf(PRISTINE_TOKENS), arrayOf(expected)),
      );
    },
  );
});
