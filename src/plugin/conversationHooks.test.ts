import { describe, expect, it } from 'vitest';

import { validateConversationHooks } from './conversationHooks.js';

const pkg = (conversationHooks?: unknown) => ({
  name: '@karmaniverous/jeeves-x-openclaw',
  ...(conversationHooks === undefined ? {} : { jeeves: { conversationHooks } }),
});

describe('validateConversationHooks', () => {
  it.each([
    ['no field', pkg()],
    ['an empty list', pkg([])],
    ['another hook only', pkg(['llm_input'])],
  ])(
    'rejects a missing declaration (%s)',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A plugin is released without naming its hook, so OpenClaw never runs it and its rules never reach the agent.',
      },
    },
    (_label, packageJson) => {
      expect(() =>
        validateConversationHooks(packageJson, ['before_prompt_build']),
      ).toThrow(/missing: before_prompt_build/);
    },
  );
});
