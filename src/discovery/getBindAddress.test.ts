import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { init, resetInit } from '../init.js';
import { getBindAddress } from './getBindAddress.js';

describe('getBindAddress', () => {
  let configRoot: string;

  beforeEach(() => {
    const base = join(
      tmpdir(),
      `jeeves-bind-test-${Date.now().toString()}-${Math.random().toString(36).slice(2, 8)}`,
    );
    configRoot = join(base, 'config');
    const workspace = join(base, 'workspace');
    mkdirSync(workspace, { recursive: true });
    mkdirSync(join(configRoot, 'jeeves-core'), { recursive: true });
    init({ workspacePath: workspace, configRoot });
  });

  afterEach(() => {
    resetInit();
    vi.unstubAllEnvs();
  });

  it(
    'reads from core config',
    {
      meta: {
        harm: 'access',
        catches:
          'Services that the core config keeps on this machine listen on the network.',
      },
    },
    () => {
      writeFileSync(
        join(configRoot, 'jeeves-core', 'config.json'),
        JSON.stringify({ bindAddress: '192.168.1.1' }),
      );
      expect(getBindAddress()).toBe('192.168.1.1');
    },
  );

  it(
    'reads from the environment',
    {
      meta: {
        harm: 'access',
        catches:
          'Services that JEEVES_BIND_ADDRESS keeps on this machine listen on the network.',
      },
    },
    () => {
      vi.stubEnv('JEEVES_BIND_ADDRESS', '127.0.0.1');
      expect(getBindAddress()).toBe('127.0.0.1');
    },
  );

  it(
    'component config overrides core config',
    {
      meta: {
        harm: 'access',
        catches:
          'A service that is set to listen on this machine only listens on the network.',
      },
    },
    () => {
      writeFileSync(
        join(configRoot, 'jeeves-core', 'config.json'),
        JSON.stringify({ bindAddress: '192.168.1.1' }),
      );
      const componentDir = join(configRoot, 'jeeves-watcher');
      if (!existsSync(componentDir))
        mkdirSync(componentDir, { recursive: true });
      writeFileSync(
        join(componentDir, 'config.json'),
        JSON.stringify({ bindAddress: '172.16.0.1' }),
      );
      expect(getBindAddress('watcher')).toBe('172.16.0.1');
    },
  );
});
