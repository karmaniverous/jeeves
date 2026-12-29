import { describe, expect, it } from 'vitest';

import { CommandFailedError } from './commandRunner.js';
import { fakeRunner } from './fakePorts.js';
import { readPluginsConfig } from './openclawState.js';

describe('readPluginsConfig', () => {
  it(
    'fails loudly on any other error',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'An OpenClaw config that could not be read counts as empty, and settings are written over what is there.',
      },
    },
    async () => {
      const fake = fakeRunner({
        'openclaw config get': {
          exitCode: 1,
          stdout: '{"ok":false,"error":{"message":"Invalid config"}}',
          stderr: '',
        },
      });
      await expect(readPluginsConfig(fake.runner)).rejects.toBeInstanceOf(
        CommandFailedError,
      );
    },
  );
});
