import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PatchRunReport } from './openclawPatch/patchRunner.js';
import { runPostPluginSteps } from './postPluginSteps.js';

vi.mock('./openclawPatch/patchOpenclawCommand.js', () => ({
  runOpenClawPatches: vi.fn(() => ({
    changed: false,
    failed: false,
    results: [],
  })),
}));

vi.mock('./skills/skillsCommand.js', () => ({
  runSkillsCommand: vi.fn(() =>
    Promise.resolve({ exitCode: 0, changed: false }),
  ),
}));

const report = (over: Partial<PatchRunReport> = {}): PatchRunReport => ({
  changed: false,
  failed: false,
  results: [],
  ...over,
});

let order: string[];
let dryRuns: (boolean | undefined)[];

beforeEach(() => {
  order = [];
  dryRuns = [];
  vi.clearAllMocks();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Run the steps with recording fakes. */
const run = (
  opts: { dryRun?: boolean; skipPatch?: boolean },
  patch = report(),
  skillsExit = 0,
) =>
  runPostPluginSteps({
    dryRun: opts.dryRun ?? false,
    skipPatch: opts.skipPatch ?? false,
    skillsMode: 'managed',
    runPatches: ({ dryRun }) => {
      dryRuns.push(dryRun);
      order.push('patch');
      return patch;
    },
    runSkills: ({ dryRun }) => {
      dryRuns.push(dryRun);
      order.push('skills');
      return Promise.resolve({ exitCode: skillsExit, changed: false });
    },
  });

describe('runPostPluginSteps', () => {
  it(
    'passes a dry run on to both steps',
    {
      meta: {
        harm: 'unwanted-run',
        catches:
          'install --dry-run or update --dry-run patches OpenClaw or changes its skills config.',
      },
    },
    async () => {
      await run({ dryRun: true });
      expect(dryRuns).toEqual([true, true]);
    },
  );

  it(
    'skipPatch leaves out the patch',
    {
      meta: {
        harm: 'unwanted-run',
        catches: "--skip-patch still changes OpenClaw's own files.",
      },
    },
    async () => {
      await run({ skipPatch: true });
      expect(order).toEqual(['skills']);
    },
  );

  it.each([
    ['a patch failure', report({ failed: true }), 0],
    ['a skills failure', report(), 1],
  ])(
    'still runs both steps and reports failed on %s',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A failed patch or skills step is not passed on, so the command exits with 0.',
      },
    },
    async (_l, patch, exit) => {
      const result = await run({}, patch, exit);

      expect(order).toEqual(['patch', 'skills']);
      expect(result.failed).toBe(true);
    },
  );
});
