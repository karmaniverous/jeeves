import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  loadWorkspaceConfig,
  resolveConfigValue,
  WORKSPACE_CONFIG_FILE,
} from './workspaceConfig.js';

describe('loadWorkspaceConfig', () => {
  let testDir: string;

  beforeEach(() => {
    testDir = join(tmpdir(), `jeeves-wsc-test-${String(Date.now())}`);
    mkdirSync(testDir, { recursive: true });
  });

  afterEach(() => {
    rmSync(testDir, { recursive: true, force: true });
  });

  it(
    'returns undefined and warns for corrupt JSON',
    {
      meta: {
        harm: 'silent-failure',
        catches: 'A broken jeeves.config.json is ignored without a warning.',
      },
    },
    () => {
      const warnSpy = vi.spyOn(console, 'warn').mockReturnValue(undefined);
      writeFileSync(join(testDir, WORKSPACE_CONFIG_FILE), 'not json');
      expect(loadWorkspaceConfig(testDir)).toBeUndefined();
      expect(warnSpy).toHaveBeenCalledOnce();
      expect(warnSpy.mock.calls[0]?.[0]).toContain('failed to load');
      warnSpy.mockRestore();
    },
  );
});

describe('resolveConfigValue', () => {
  it(
    'returns flag value when all sources present',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'An option such as --config-root is overruled by the environment, so a command changes another instance.',
      },
    },
    () => {
      const result = resolveConfigValue('flag', 'env', 'file', 'default');
      expect(result).toEqual({ value: 'flag', provenance: 'flag' });
    },
  );
});
