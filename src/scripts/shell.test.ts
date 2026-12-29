/**
 * Tests for client shell utilities.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { run, runWithRetry } from './shell.js';

describe('run', () => {
  it(
    'throws on non-zero exit',
    {
      meta: {
        harm: 'silent-failure',
        catches: 'A failed command counts as done, and the script goes on.',
      },
    },
    () => {
      expect(() => run('node', ['-e', 'process.exit(1)'])).toThrow(
        'failed (exit 1)',
      );
    },
  );
});

describe('runWithRetry', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jr-run-retry-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it(
    'by default does not retry other failures',
    {
      meta: {
        harm: 'unwanted-run',
        catches:
          'A command that failed after doing its work, such as sending a mail, is run again.',
      },
    },
    () => {
      const counterFile = path.join(tmpDir, 'counter');
      const script = `require('fs').appendFileSync(${JSON.stringify(counterFile)}, 'x'); process.exit(1);`;
      expect(() =>
        runWithRetry('node', ['-e', script], { backoffMs: 1 }),
      ).toThrow('failed (exit 1)');
      expect(fs.readFileSync(counterFile, 'utf8')).toBe('x');
    },
  );
});
