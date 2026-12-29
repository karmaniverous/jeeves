import { describe, expect, it } from 'vitest';

import { filterTransientNoise } from './transientNoise.js';

// Samples from a real `jeeves install` (OpenClaw 2026.9.6, core 0.6.0-9, #117).
const R = 'jeeves-runner-openclaw';
const W = 'jeeves-watcher-openclaw';

const ESC = '\u001b';
const color = (code: number, s: string): string =>
  `${ESC}[${String(code)}m${s}${ESC}[39m`;

const stale = (id: string): string =>
  `plugins.entries.${id}: plugin not found: ${id} (stale config entry ignored; remove it from plugins config)`;
const migration = (
  id: string,
  reason = 'The configured plugin package is missing or has not converged.',
): string =>
  `${color(32, '[state-migrations]')} ${color(33, `Plugin "${id}" data/settings upgrade is unfinished: ${reason} Your existing data and settings have been kept. Run "openclaw update repair", then "openclaw doctor --fix" to retry the upgrade. pluginId=${id} status=pending`)}`;

const box = (bodyLines: string[]): string[] => [
  '│',
  '◇  Doctor warnings ───────────────────────────────────────────────────────╮',
  '│                                                                         │',
  ...bodyLines.map((l) => `│  ${l.padEnd(71)}│`),
  '│                                                                         │',
  '├─────────────────────────────────────────────────────────────────────────╯',
];
const unfinishedBox = (id: string): string[] =>
  box([
    `- Plugin "${id}" data/settings upgrade is`,
    '  unfinished: The configured plugin package is missing or has not',
    '  converged. Your existing data and settings have been kept. Run',
    '  "openclaw update repair", then "openclaw doctor --fix" to retry the',
    '  upgrade.',
  ]);

describe('filterTransientNoise', () => {
  it(
    'keeps a box about a plugin that is not pending',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A real warning from OpenClaw about an installed plugin is hidden as noise.',
      },
    },
    () => {
      const text = unfinishedBox(W).join('\n');
      expect(filterTransientNoise(text, new Set([R])).text).toBe(text);
    },
  );

  it(
    'keeps a box with any other bullet in it',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A real warning in the same box as a harmless one is hidden with it.',
      },
    },
    () => {
      const text = box([
        `- Plugin "${R}" data/settings upgrade is unfinished: missing or has`,
        '  not converged.',
        '- Gateway auth token is weak.',
      ]).join('\n');
      expect(filterTransientNoise(text, new Set([R])).text).toBe(text);
    },
  );

  it(
    'keeps an unfinished upgrade with a different reason',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'An upgrade that really failed is hidden as one that is still on its way.',
      },
    },
    () => {
      const text = box([
        `- Plugin "${R}" data/settings upgrade is unfinished: migration step`,
        '  3 threw an error.',
      ]).join('\n');
      expect(filterTransientNoise(text, new Set([R])).text).toBe(text);
      const line = migration(R, 'Migration step 3 threw an error.');
      expect(filterTransientNoise(line, new Set([R])).text).toBe(line);
    },
  );

  it(
    'keeps other items of a warning line',
    {
      meta: {
        harm: 'silent-failure',
        catches:
          'A real config warning on the same line as a harmless one is hidden with it.',
      },
    },
    () => {
      const other = 'plugins.entries.x: unknown key "foo"';
      const text = `Config warnings: ${stale(R)}; ${other}`;
      expect(filterTransientNoise(text, new Set([R])).text).toBe(
        `Config warnings: ${other}`,
      );
    },
  );
});
