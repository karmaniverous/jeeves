import { describe, expect, it, vi } from 'vitest';

import type { PromptBuildHandler } from './hookTypes.js';
import { registerPromptContext } from './promptContext.js';
import type { PluginApi } from './types.js';

type OnArgs = Parameters<NonNullable<PluginApi['on']>>;

function makeApi(withOn = true) {
  const calls: OnArgs[] = [];
  const warn = vi.fn();
  const api: PluginApi = {
    registerTool: vi.fn(),
    logger: { warn },
    ...(withOn
      ? {
          on: (...args: OnArgs) => {
            calls.push(args);
          },
        }
      : {}),
  };
  return { api, calls, warn };
}

const event = { prompt: 'hi', messages: [] };

async function invoke(handler: PromptBuildHandler) {
  return handler(event, { agentId: 'main' });
}

describe('registerPromptContext', () => {
  it.each([
    ['a text', 'Rules.'],
    ['a function', () => 'Rules.'],
  ])(
    'gives the agent the rules from %s',
    {
      meta: {
        harm: 'silent-failure',
        catches: "A plugin's rules never reach the agent, and nothing says so.",
      },
    },
    async (_, content) => {
      const { api, calls } = makeApi();
      registerPromptContext(api, { content });
      expect(await invoke(calls[0][1])).toEqual({
        appendSystemContext: 'Rules.',
      });
    },
  );

  it(
    'swallows and logs provider errors',
    {
      meta: {
        harm: 'outage',
        catches:
          "An error in one plugin's rules stops every prompt, or is not logged.",
      },
    },
    async () => {
      const { api, calls, warn } = makeApi();
      registerPromptContext(api, {
        content: () => {
          throw new Error('down');
        },
      });
      expect(await invoke(calls[0][1])).toBeUndefined();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('down'));
    },
  );

  it(
    'returns false and warns when the host lacks api.on',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'On a host that cannot add rules to the prompt they are missing without a warning.',
      },
    },
    () => {
      const { api, warn } = makeApi(false);
      expect(registerPromptContext(api, { content: 'x' })).toBe(false);
      expect(warn).toHaveBeenCalledOnce();
    },
  );
});
