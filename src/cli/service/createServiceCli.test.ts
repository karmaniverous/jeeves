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

import { init, resetInit } from '../../init';
import { makeTestDescriptor } from '../../test/makeTestDescriptor';
import { createServiceCli } from './createServiceCli';

describe('createServiceCli', () => {
  let testDir: string;

  beforeEach(() => {
    testDir = mkdtempSync(join(tmpdir(), 'jeeves-cli-test-'));
    const configDir = join(testDir, 'config');
    mkdirSync(join(configDir, 'jeeves-watcher'), { recursive: true });
    init({ workspacePath: join(testDir, 'workspace'), configRoot: configDir });
  });

  afterEach(() => {
    resetInit();
    rmSync(testDir, { recursive: true, force: true });
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  describe('init command execution', () => {
    it(
      'should skip existing config file',
      {
        meta: {
          harm: 'data-loss',
          catches: "init replaces the user's config file with the template.",
        },
      },
      async () => {
        const descriptor = makeTestDescriptor();
        const program = createServiceCli(descriptor);
        const outputDir = join(testDir, 'init-existing');
        mkdirSync(outputDir, { recursive: true });

        const configPath = join(outputDir, descriptor.configFileName);
        const existingContent = '{"existing": true}\n';
        writeFileSync(configPath, existingContent);

        const logSpy = vi
          .spyOn(console, 'log')
          .mockImplementation(() => undefined);

        await program.parseAsync(['node', 'test', 'init', '-o', outputDir]);

        expect(readFileSync(configPath, 'utf-8')).toBe(existingContent);
        expect(logSpy).toHaveBeenCalledWith(
          expect.stringContaining('already exists'),
        );
      },
    );
  });

  describe('config validate command execution', () => {
    const strictSchema = z.object({
      port: z.number().int().positive(),
      watchPaths: z.array(z.string()).default([]),
    });

    it(
      'should reject an invalid config file',
      {
        meta: {
          harm: 'silent-failure',
          catches:
            'config validate exits with 0 for a config that the service refuses.',
        },
      },
      async () => {
        const descriptor = makeTestDescriptor({ configSchema: strictSchema });
        const program = createServiceCli(descriptor);

        const invalidConfigPath = join(testDir, 'invalid-config.json');
        writeFileSync(invalidConfigPath, JSON.stringify({ port: -1 }));

        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        const errorSpy = vi
          .spyOn(console, 'error')
          .mockImplementation(() => undefined);

        await program.parseAsync([
          'node',
          'test',
          'config',
          'validate',
          '-c',
          invalidConfigPath,
        ]);

        expect(errorSpy).toHaveBeenCalledWith(
          expect.stringContaining('Validation failed'),
        );
        expect(process.exitCode).toBe(1);
      },
    );
  });

  describe('config apply command execution', () => {
    it.each([
      ['merges by default', [], { patch: { port: 2 } }],
      [
        'replaces on request',
        ['--replace'],
        { patch: { port: 2 }, replace: true },
      ],
    ])(
      '%s',
      {
        meta: {
          harm: 'data-loss',
          catches:
            'config apply with one setting replaces the whole config of the service, or --replace is ignored.',
        },
      },
      async (_, args, body) => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        const fetchSpy = vi
          .spyOn(globalThis, 'fetch')
          .mockResolvedValue(Response.json({ applied: true }));
        const file = join(testDir, 'patch.json');
        writeFileSync(file, JSON.stringify({ port: 2 }));

        await createServiceCli(makeTestDescriptor()).parseAsync(
          ['config', 'apply', '-f', file, ...args],
          { from: 'user' },
        );

        const sent = new Request(...fetchSpy.mock.calls[0]);
        expect(await sent.json()).toEqual(body);
      },
    );
  });
});
