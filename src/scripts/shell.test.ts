/**
 * Tests for client shell utilities.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { run, runWithRetry } from './shell.js';

it.skipIf(process.platform === 'win32')(
  'run throws when the command is killed',
  {
    meta: {
      harm: 'silent-failure',
      catches: 'A command that the system killed counts as done.',
    },
  },
  () => {
    expect(() =>
      run('node', ['-e', 'process.kill(process.pid, "SIGKILL")']),
    ).toThrow('failed (exit null)');
  },
);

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
