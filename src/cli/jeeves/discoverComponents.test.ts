import { Command } from '@commander-js/extra-typings';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { registerComponentProxies } from './discoverComponents';

afterEach(() => {
  process.exitCode = undefined;
});

describe('registerComponentProxies', () => {
  const component = { name: 'watcher', bin: '/g/watcher/cli.js' };

  it(
    'forwards every argument, including --help, and the exit code',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A failed component command exits with 0 when it is run through jeeves.',
      },
    },
    async () => {
      const run = vi.fn(() => 3);
      const program = new Command().exitOverride();
      registerComponentProxies(program, [component], run);
      await program.parseAsync(
        ['watcher', 'search', 'q', '--limit', '5', '--help'],
        { from: 'user' },
      );
      expect(run).toHaveBeenCalledWith('/g/watcher/cli.js', [
        'search',
        'q',
        '--limit',
        '5',
        '--help',
      ]);
      expect(process.exitCode).toBe(3);
    },
  );
});
