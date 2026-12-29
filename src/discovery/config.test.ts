import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { loadConfig } from './config';

describe('config', () => {
  let testDir: string;

  beforeEach(() => {
    testDir = join(tmpdir(), `jeeves-cfg-test-${String(Date.now())}`);
    mkdirSync(testDir, { recursive: true });
  });

  afterEach(() => {
    rmSync(testDir, { recursive: true, force: true });
  });

  describe('loadConfig', () => {
    it(
      'should load a v0.x config file that still has registryCache',
      {
        meta: {
          harm: 'broken-upgrade',
          catches:
            'A core config from v0.x is refused after an update, so the configured addresses are ignored.',
        },
      },
      () => {
        writeFileSync(
          join(testDir, 'config.json'),
          JSON.stringify({
            $schema: './config.schema.json',
            owners: ['jason'],
            bindAddress: '127.0.0.1',
            services: {},
            registryCache: { ttlSeconds: 3600 },
          }),
        );
        expect(loadConfig(testDir)).toEqual({
          $schema: './config.schema.json',
          owners: ['jason'],
          bindAddress: '127.0.0.1',
          services: {},
        });
      },
    );
  });
});
