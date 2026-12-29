import { homedir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { resolveWorkspacePath } from './resolve.js';
import type { PluginApi } from './types.js';

describe('resolveWorkspacePath', () => {
  const apiWith = (
    workspace?: string,
    warn = vi.fn<(message: string) => void>(),
  ): PluginApi & { warn: typeof warn } => ({
    ...(workspace === undefined
      ? {}
      : { config: { agents: { defaults: { workspace } } } }),
    resolvePath: () => '/plugin/root',
    logger: { warn },
    registerTool: vi.fn(),
    warn,
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it(
    'returns the configured workspace first, ~ expanded',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'A plugin reads and writes in another workspace than the configured one.',
      },
    },
    () => {
      expect(
        resolveWorkspacePath(apiWith('/from/config'), { workspaceDir: '/ctx' }),
      ).toBe('/from/config');
      expect(resolveWorkspacePath(apiWith('~/ws'))).toBe(join(homedir(), 'ws'));
      expect(resolveWorkspacePath(apiWith('~'))).toBe(homedir());
    },
  );
});
