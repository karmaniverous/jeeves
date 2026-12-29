import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { init, registerComponentConfigPath, resetInit } from '../init';
import { makeTestDescriptor } from '../test/makeTestDescriptor';
import {
  createConfigApplyHandler,
  JEEVES_CONFIG_WRITE_FAILED,
} from './configApplyHandler';

const testSchema = z.object({
  port: z.number().int().positive().default(1936),
  watchPaths: z.array(z.string()).default([]),
  debug: z.boolean().default(false),
});

function makeDescriptor(
  overrides: Parameters<typeof makeTestDescriptor>[0] = {},
) {
  return makeTestDescriptor({
    configSchema: testSchema,
    initTemplate: () => ({ port: 1936, watchPaths: [], debug: false }),
    startCommand: (cp: string) => ['node', 'index.js', '-c', cp],
    ...overrides,
  });
}

describe('createConfigApplyHandler', () => {
  let testDir: string;
  let configDir: string;

  beforeEach(() => {
    testDir = mkdtempSync(join(tmpdir(), 'jeeves-ca-test-'));
    configDir = join(testDir, 'config');
    mkdirSync(join(configDir, 'jeeves-watcher'), { recursive: true });
    init({ workspacePath: join(testDir, 'workspace'), configRoot: configDir });
  });

  afterEach(() => {
    resetInit();
    rmSync(testDir, { recursive: true, force: true });
  });

  it(
    'deep-merges nested objects into the raw file',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'A patch of one nested setting replaces the whole object around it.',
      },
    },
    async () => {
      const existingPath = join(configDir, 'jeeves-watcher', 'config.json');
      writeFileSync(
        existingPath,
        JSON.stringify({ port: 1936, nested: { a: 1, b: 1 } }),
      );
      const handler = createConfigApplyHandler(makeDescriptor());
      const result = await handler({ patch: { nested: { b: 2 } } });
      expect(result.status).toBe(200);
      expect(JSON.parse(readFileSync(existingPath, 'utf-8'))).toEqual({
        port: 1936,
        nested: { a: 1, b: 2 },
      });
    },
  );

  it(
    'answers a caller-facing 500 when the write fails; path and error are logged only',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A failed write is answered with 200, or is not logged, so the setting looks saved.',
      },
    },
    async () => {
      const path = join(testDir, 'no-such-dir', 'config.json');
      const handler = createConfigApplyHandler(makeDescriptor(), path);
      const logger = { error: vi.fn() };
      const result = await handler({ patch: { port: 2000 } }, logger);
      expect(result).toEqual({
        status: 500,
        body: {
          statusCode: 500,
          code: JEEVES_CONFIG_WRITE_FAILED,
          error: 'Internal Server Error',
          message: 'The config file could not be written.',
        },
      });
      expect(JSON.stringify(result.body)).not.toMatch(/no-such-dir|ENOENT/);
      expect(logger.error).toHaveBeenCalledExactlyOnceWith(
        {
          path,
          err: expect.objectContaining({ code: 'ENOENT' }) as unknown,
        },
        'Config apply: the config file could not be written',
      );
    },
  );

  it(
    'should use customMerge when provided',
    {
      meta: {
        harm: 'data-loss',
        catches:
          "The service's own merge is ignored, so a patch replaces a list that the service would have merged.",
      },
    },
    async () => {
      const existingPath = join(configDir, 'jeeves-watcher', 'config.json');
      writeFileSync(
        existingPath,
        JSON.stringify({ port: 1936, watchPaths: ['/old'], debug: true }),
      );

      const customMerge = vi.fn(
        (
          existing: Record<string, unknown>,
          patch: Record<string, unknown>,
        ): Record<string, unknown> => ({
          ...existing,
          ...patch,
          watchPaths: [
            ...((existing.watchPaths as string[] | undefined) ?? []),
            ...((patch.watchPaths as string[] | undefined) ?? []),
          ],
        }),
      );

      const handler = createConfigApplyHandler(makeDescriptor({ customMerge }));
      const result = await handler({
        patch: { watchPaths: ['/new'] },
      });

      expect(result.status).toBe(200);
      expect(customMerge).toHaveBeenCalledExactlyOnceWith(
        { port: 1936, watchPaths: ['/old'], debug: true },
        { watchPaths: ['/new'] },
      );

      const written = JSON.parse(readFileSync(existingPath, 'utf-8')) as Record<
        string,
        unknown
      >;
      expect(written.watchPaths).toEqual(['/old', '/new']); // concatenated, not replaced
      expect(written.port).toBe(1936);
    },
  );

  it(
    'callback fails: 200 with a caller-facing warning; error and path logged (spec 5d.2)',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'The setting is saved but not taken over by the running service, and neither the reply nor the log says so.',
      },
    },
    async () => {
      const error = new Error('reload failed: secret detail');
      const callback = vi.fn().mockRejectedValue(error);
      const handler = createConfigApplyHandler(
        makeDescriptor({ onConfigApply: callback }),
      );
      const logger = { error: vi.fn() };

      const result = await handler({ patch: { port: 2000 } }, logger);

      expect(result).toEqual({
        status: 200,
        body: {
          applied: true,
          warning: 'The config was written but could not be applied.',
          config: { port: 2000, watchPaths: [], debug: false },
        },
      });
      expect(JSON.stringify(result.body)).not.toMatch(/secret|reload/);
      expect(logger.error.mock.calls).toEqual([
        [
          {
            path: join(configDir, 'jeeves-watcher', 'config.json'),
            err: error,
          },
          'Config apply: the config was written but could not be applied',
        ],
      ]);
      // The file was written before the callback ran.
      expect(
        JSON.parse(
          readFileSync(
            join(configDir, 'jeeves-watcher', 'config.json'),
            'utf-8',
          ),
        ),
      ).toEqual({ port: 2000 });
    },
  );

  it(
    'should use registered config path instead of derived path',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'The setting is written to a file that the service never reads, and the reply says it was applied.',
      },
    },
    async () => {
      // Create an alternate config directory outside the default configRoot
      const altDir = join(testDir, 'alt-config');
      mkdirSync(altDir, { recursive: true });
      const altConfigPath = join(altDir, 'config.json');
      writeFileSync(
        altConfigPath,
        JSON.stringify({ port: 9999, watchPaths: ['/alt'], debug: true }),
      );

      // Register the alternate path
      registerComponentConfigPath('watcher', altConfigPath);

      const handler = createConfigApplyHandler(makeDescriptor());
      const result = await handler({ patch: { port: 5000 } });

      expect(result.status).toBe(200);

      // Verify it merged with the alt config (port overridden, other fields preserved)
      const written = JSON.parse(
        readFileSync(altConfigPath, 'utf-8'),
      ) as Record<string, unknown>;
      expect(written.port).toBe(5000);
      expect(written.watchPaths).toEqual(['/alt']); // preserved from alt config
      expect(written.debug).toBe(true); // preserved from alt config
    },
  );
});
