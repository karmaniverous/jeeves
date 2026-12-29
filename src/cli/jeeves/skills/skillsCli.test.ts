/**
 * The `jeeves skills` CLI layer: flag parsing, the dry-run footer and the
 * exit code. `runSkillsCommand` itself is covered in `skillsCommand*.test.ts`.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { Command } from '@commander-js/extra-typings';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DRY_RUN_COMPLETE } from '../cliOutput.js';
import type { CommandResult } from '../plugins/commandRunner.js';
import { failed, fakeRunner, fakeTempFiles, ok } from '../plugins/fakePorts.js';
import { registerSkillsCommand } from './skillsCli.js';

const GET = 'openclaw config get skills --json';

let pkgRoot: string;
let workspace: string;
let logs: string[];
let errors: string[];

beforeEach(() => {
  pkgRoot = mkdtempSync(path.join(tmpdir(), 'jeeves-skills-cli-'));
  for (const folder of [
    path.join('skills', 'general'),
    path.join('skills', 'openclaw'),
    path.join('skills', 'self-hosted'),
  ]) {
    mkdirSync(path.join(pkgRoot, folder, 'x'), { recursive: true });
    writeFileSync(path.join(pkgRoot, folder, 'x', 'SKILL.md'), '# x');
  }
  workspace = mkdtempSync(path.join(tmpdir(), 'jeeves-skills-ws-'));
  logs = [];
  errors = [];
});

afterEach(() => {
  rmSync(pkgRoot, { recursive: true, force: true });
  rmSync(workspace, { recursive: true, force: true });
  process.exitCode = undefined;
});

const MISSING = new Error('spawn openclaw ENOENT');
const noDist = (): string => {
  throw new Error('no dist');
};

/** Run `jeeves skills <args>` against a fake OpenClaw. */
async function runCli(
  args: string[],
  getResponse: CommandResult | Error = ok(JSON.stringify({})),
  resolveDist: () => string = noDist,
): Promise<{ batch: () => unknown; calls: () => string[] }> {
  const { runner, lines } =
    getResponse instanceof Error
      ? { runner: () => Promise.reject(getResponse), lines: () => [] }
      : fakeRunner({ [GET]: getResponse });
  const temp = fakeTempFiles();
  const program = new Command().exitOverride();
  registerSkillsCommand(program, {
    runner,
    tempFiles: temp.files,
    log: (l) => logs.push(l),
    error: (l) => errors.push(l),
    packageRoot: pkgRoot,
    shadowSources: [],
    resolveDist,
  });
  await program.parseAsync([
    'node',
    'jeeves',
    'skills',
    ...args,
    '-w',
    workspace,
  ]);
  return { batch: temp.batch, calls: lines };
}

describe('jeeves skills', () => {
  it(
    'install --dry-run applies nothing and prints the dry-run footer',
    {
      meta: {
        harm: 'unwanted-run',
        catches: 'skills install --dry-run changes the OpenClaw config.',
      },
    },
    async () => {
      const { batch, calls } = await runCli(['install', '--dry-run']);

      expect(batch()).toBeUndefined();
      expect(calls()).toEqual([GET]);
      expect(logs.at(-1)).toBe(DRY_RUN_COMPLETE);
    },
  );

  it.each([
    ['uninstall', 'OpenClaw fails', failed('boom'), noDist],
    ['install', 'OpenClaw is missing', MISSING, noDist],
    ['uninstall', 'only the openclaw command is missing', MISSING, () => '/d'],
  ])(
    '%s exits non-zero when %s',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'The command exits with 0 although it changed nothing in OpenClaw.',
      },
    },
    async (action, _, response, resolveDist) => {
      await runCli([action], response, resolveDist);

      expect(errors[0]).toContain(`skills ${action}: FAILED`);
      expect(process.exitCode).toBe(1);
    },
  );
});
