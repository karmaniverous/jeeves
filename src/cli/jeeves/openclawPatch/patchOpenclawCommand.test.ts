import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { Command } from '@commander-js/extra-typings';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { PatchLogger } from './distPatchIo.js';
import { registerPatchOpenClawCommand } from './patchOpenclawCommand.js';
import type { DistPatch } from './patchRunner.js';

const PRISTINE = 'const toolOrder = [\n\t\t"read",\n\t\t"grep"\n\t];\n';

let distDir: string;
let logs: string[];
let errors: string[];
let logger: PatchLogger;

beforeEach(() => {
  distDir = fs.mkdtempSync(path.join(os.tmpdir(), 'patch-openclaw-cli-'));
  fs.writeFileSync(path.join(distDir, 'system-prompt-DEAD.mjs'), PRISTINE);
  logs = [];
  errors = [];
  logger = {
    log: (l) => logs.push(l),
    error: (l) => errors.push(l),
  };
});

afterEach(() => {
  fs.rmSync(distDir, { recursive: true, force: true });
  process.exitCode = undefined;
});

/** Run `jeeves patch-openclaw` with injected ports. */
async function runCli(
  args: string[],
  ports: { patches?: readonly DistPatch[]; resolveDist?: () => string } = {},
): Promise<void> {
  const program = new Command();
  registerPatchOpenClawCommand(program, {
    logger,
    resolveDist: () => distDir,
    ...ports,
  });
  await program.parseAsync(['node', 'jeeves', 'patch-openclaw', ...args]);
}

const readDist = (): string =>
  fs.readFileSync(path.join(distDir, 'system-prompt-DEAD.mjs'), 'utf8');

describe('jeeves patch-openclaw', () => {
  it(
    '--dry-run writes nothing',
    {
      meta: {
        harm: 'unwanted-run',
        catches: "patch-openclaw --dry-run changes OpenClaw's files.",
      },
    },
    async () => {
      await runCli(['--dry-run']);

      expect(readDist()).toBe(PRISTINE);
      expect(logs.some((l) => l.includes('WOULD PATCH'))).toBe(true);
      expect(process.exitCode).toBeUndefined();
    },
  );

  it(
    'runs every patch when one fails, and exits non-zero',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A failed patch stops the ones after it, or the command exits with 0.',
      },
    },
    async () => {
      const ran: string[] = [];
      const patches: DistPatch[] = [
        {
          name: 'broken',
          run: () => {
            ran.push('broken');
            throw new Error('boom');
          },
        },
        {
          name: 'fine',
          run: () => {
            ran.push('fine');
            return { name: 'fine', status: 'already-patched', message: 'ok' };
          },
        },
      ];

      await runCli([], { patches });

      expect(ran).toEqual(['broken', 'fine']);
      expect(logs).toContain('  FAILED  broken — boom');
      expect(process.exitCode).toBe(1);
    },
  );

  it(
    'reports a missing OpenClaw install as a failure instead of throwing',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'patch-openclaw exits with 0 when it found no OpenClaw to patch.',
      },
    },
    async () => {
      await runCli([], {
        resolveDist: () => {
          throw new Error('OpenClaw dist directory not found.');
        },
      });

      expect(errors).toEqual([
        '[patch-openclaw] FAILED: OpenClaw dist directory not found.',
      ]);
      expect(process.exitCode).toBe(1);
    },
  );
});
