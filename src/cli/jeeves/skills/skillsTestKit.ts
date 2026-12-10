/**
 * Shared fixture for the `runSkillsCommand` tests: a fake package root
 * with one skill in each shipped folder, a temp workspace `skills/`
 * folder, and a line-capturing logger. Test-only.
 *
 * @module
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach } from 'vitest';

/** `config get` for the skills slice. */
export const GET = 'openclaw config get skills --json';

/** OpenClaw's "not set" response for the skills slice. */
export const UNSET_NOT_SET = {
  error: { message: 'Config path is valid but unset: skills' },
};

/** Create `<dir>/<name>/SKILL.md`. */
export function makeSkill(dir: string, name: string): void {
  mkdirSync(path.join(dir, name), { recursive: true });
  writeFileSync(path.join(dir, name, 'SKILL.md'), `# ${name}`);
}

/** A logger that records every line. */
export function logger(): { log: (l: string) => void; lines: string[] } {
  const lines: string[] = [];
  return {
    log: (l) => {
      lines.push(l);
    },
    lines,
  };
}

/**
 * The package's three skill folders under a fake package root.
 *
 * @param pkgRoot - The fake package root.
 * @returns The folder paths.
 */
export const pkgDirs = (pkgRoot: string) => ({
  general: path.join(pkgRoot, 'skills', 'general'),
  openclaw: path.join(pkgRoot, 'skills', 'openclaw'),
  selfHosted: path.join(pkgRoot, 'skills', 'self-hosted'),
});

/**
 * The `extraDirs` entries managed mode wires, in order.
 *
 * @param pkgRoot - The fake package root.
 * @returns general, openclaw.
 */
export const managedDirs = (pkgRoot: string): string[] => {
  const d = pkgDirs(pkgRoot);
  return [d.general, d.openclaw];
};

/**
 * The `extraDirs` entries self-hosted mode wires, in order.
 *
 * @param pkgRoot - The fake package root.
 * @returns general, openclaw, self-hosted.
 */
export const selfHostedDirs = (pkgRoot: string): string[] => [
  ...managedDirs(pkgRoot),
  pkgDirs(pkgRoot).selfHosted,
];

/** Per-test fixture paths. */
export interface SkillsFixture {
  /** Fake package root holding `skills/{general,openclaw,self-hosted}/`. */
  pkgRoot: string;
  /** A temp folder standing in for the workspace `skills/`. */
  workspaceSkillsDir: string;
}

/**
 * Register hooks that build and remove the fixture around each test.
 *
 * @returns The fixture (its paths are refreshed per test).
 */
export function useSkillsFixture(): SkillsFixture {
  const fx: SkillsFixture = { pkgRoot: '', workspaceSkillsDir: '' };
  beforeEach(() => {
    fx.pkgRoot = mkdtempSync(path.join(tmpdir(), 'jeeves-pkg-'));
    const dirs = pkgDirs(fx.pkgRoot);
    for (const dir of Object.values(dirs)) mkdirSync(dir, { recursive: true });
    makeSkill(dirs.general, 'jeeves-platform');
    makeSkill(dirs.openclaw, 'jeeves-cli');
    makeSkill(dirs.selfHosted, 'jeeves-onboarding');
    fx.workspaceSkillsDir = mkdtempSync(
      path.join(tmpdir(), 'jeeves-ws-skills-'),
    );
  });
  afterEach(() => {
    rmSync(fx.pkgRoot, { recursive: true, force: true });
    rmSync(fx.workspaceSkillsDir, { recursive: true, force: true });
  });
  return fx;
}
