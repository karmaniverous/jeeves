import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { getWorkspacePath, init, resetInit } from '../../init';
import { makeTestDescriptor } from '../../test/makeTestDescriptor';
import { createServiceCli } from './createServiceCli';

describe('createServiceCli', () => {
  let testDir: string;

  beforeEach(() => {
    testDir = join(tmpdir(), `jeeves-cli-test-${String(Date.now())}`);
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

  // --- start command ---

  describe('start command execution', () => {
    it(
      'start command should initialize core before calling run',
      {
        meta: {
          harm: 'outage',
          catches:
            'start runs the service before the config root is set, so it stops at its first use of a path.',
        },
      },
      async () => {
        // Reset init state so we can verify start command calls init
        resetInit();

        // getWorkspacePath() throws when init wasn't called before run.
        const runSpy = vi.fn(() => {
          getWorkspacePath();
          return Promise.resolve();
        });
        const descriptor = makeTestDescriptor({ run: runSpy });
        const program = createServiceCli(descriptor);

        await program.parseAsync([
          'node',
          'test',
          'start',
          '-c',
          '/some/config.json',
          '-w',
          '/some/workspace',
          '--config-root',
          '/some/config',
        ]);

        expect(runSpy).toHaveBeenCalledWith('/some/config.json');
      },
    );
  });

  // --- Integration tests: command execution ---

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

  describe('status command execution', () => {
    it(
      'should return error for unreachable service',
      {
        meta: {
          harm: 'silent-failure',
          catches: 'status exits with 0 when the service does not answer.',
        },
      },
      async () => {
        const program = createServiceCli(makeTestDescriptor());

        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        const errorSpy = vi
          .spyOn(console, 'error')
          .mockImplementation(() => undefined);

        await program.parseAsync(['node', 'test', 'status', '-p', '19999']);

        expect(errorSpy).toHaveBeenCalledWith(
          expect.stringContaining('Service unreachable'),
        );
        expect(process.exitCode).toBe(1);
      },
    );
  });
});
