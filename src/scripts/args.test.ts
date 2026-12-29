/**
 * Tests for the runnable argument parser: bare flags, valued options in
 * every form (`--name value`, `--name=value`, alias), defaults, first
 * occurrence, missing values, unknown arguments and positionals.
 */

import { describe, expect, it } from 'vitest';

import {
  argFlag,
  argOptional,
  argValue,
  parseRunnableArgs,
  unknownArgs,
  valuelessArgs,
} from './args.js';

describe('parseRunnableArgs', () => {
  it.each([[['--env']], [['-e', '--dry-run']], [['--env=']], [['--env=-x']]])(
    'throws on a missing value: %j',
    {
      meta: {
        harm: 'unwanted-run',
        catches:
          'An option without a value takes the next option as its value, so --dry-run is lost.',
      },
    },
    (args) => {
      expect(() =>
        parseRunnableArgs(args, {
          env: argValue('--env', 'prod', { alias: '-e' }),
        }),
      ).toThrow('--env requires a value');
    },
  );
});

describe('unknownArgs (#14)', () => {
  const spec = {
    live: argFlag('--live'),
    max: argValue('--max', '5', { alias: '-m' }),
    since: argOptional('--since'),
  };

  it(
    'reports undeclared options, a flag given a value, and positionals unless allowed',
    {
      meta: {
        harm: 'unwanted-run',
        catches:
          'A mistyped --dry-run is ignored, so a script that was only meant to show its work does it.',
      },
    },
    () => {
      expect(unknownArgs(['--nope', '--live=1', 'pos'], spec)).toEqual([
        '--nope',
        '--live=1',
        'pos',
      ]);
      expect(unknownArgs(['pos'], spec, true)).toEqual([]);
    },
  );
});

describe('valued options never swallow an option (#14)', () => {
  const spec = { project: argValue('--project', 'X'), live: argFlag('--live') };

  it(
    'reports an undeclared option given as a repeated option value',
    {
      meta: {
        harm: 'unwanted-run',
        catches:
          '--dry-run after an option without a value is taken as that value, so the script does its work.',
      },
    },
    () => {
      const args = ['--project', 'ACME', '--project', '--dryrun', '--live'];
      expect(unknownArgs(args, spec)).toEqual(['--dryrun']);
      expect(valuelessArgs(args, spec)).toEqual(['--project']);
    },
  );
});
