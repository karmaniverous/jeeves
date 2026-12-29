import { describe, expect, it } from 'vitest';

import { readDeclaredConversationHooks } from './conversationHooks.js';
import { fakeRunner, ok } from './fakePorts.js';

const PKG = '@karmaniverous/jeeves-watcher-openclaw';
const KEY = `npm view ${PKG}@1.0.0 jeeves.conversationHooks --json`;

describe('readDeclaredConversationHooks', () => {
  it.each([['"before_prompt_build"'], ['{"a":1}'], ['[1]']])(
    'rejects a malformed field %s',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          "A plugin's malformed declaration counts as none, so its hook is never allowed to run.",
      },
    },
    async (stdout) => {
      const fake = fakeRunner({ [KEY]: ok(stdout) });
      await expect(
        readDeclaredConversationHooks(fake.runner, PKG, '1.0.0'),
      ).rejects.toThrow(/must be an array of hook names/);
    },
  );
});
