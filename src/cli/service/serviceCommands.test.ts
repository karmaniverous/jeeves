import { Command } from '@commander-js/extra-typings';
import { afterEach, expect, it, vi } from 'vitest';

import type * as ManagerModule from '../../service/createServiceManager.js';
import { makeTestDescriptor } from '../../test/makeTestDescriptor.js';
import { registerServiceCommands } from './serviceCommands.js';

vi.mock(
  '../../service/createServiceManager.js',
  async (importOriginal): Promise<typeof ManagerModule> => {
    const actual = await importOriginal<typeof ManagerModule>();
    return {
      ...actual,
      createServiceManager: (descriptor) => ({
        ...actual.createServiceManager(descriptor),
        restart: () => {
          throw new Error('refused');
        },
      }),
    };
  },
);

afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
});

it(
  'a failed service command exits non-zero',
  {
    meta: {
      harm: 'silent-failure',
      catches:
        'service restart or another service command fails and exits with 0.',
    },
  },
  async () => {
    const error = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const program = new Command();
    registerServiceCommands(program, makeTestDescriptor());
    await program.parseAsync(['service', 'restart'], { from: 'user' });
    expect(error).toHaveBeenCalledWith('Restart failed: refused');
    expect(process.exitCode).toBe(1);
  },
);
