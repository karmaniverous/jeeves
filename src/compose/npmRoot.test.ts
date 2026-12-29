/**
 * `runNpmRootGlobal` with a hung npm that never closes its output (as a
 * grandchild of `cmd.exe` can on Windows).
 *
 * @module
 */

import { ChildProcess } from 'node:child_process';
import { PassThrough } from 'node:stream';

import { describe, expect, it, vi } from 'vitest';

import { runNpmRootGlobal } from './globalRoots.js';

/** A child process that never answers. */
function hungChild() {
  const child = new ChildProcess();
  const stdout = new PassThrough();
  child.stdout = stdout;
  return {
    child,
    stdout,
    kill: vi.spyOn(child, 'kill').mockReturnValue(true),
    unref: vi.spyOn(child, 'unref').mockReturnValue(undefined),
  };
}

describe('runNpmRootGlobal', () => {
  it(
    'gives up on a hung npm after the timeout, kills it and lets go of it',
    {
      meta: {
        harm: 'outage',
        catches:
          'A hanging npm holds a service forever at its first use of shared text.',
      },
    },
    async () => {
      vi.useFakeTimers();
      try {
        const { child, stdout, kill, unref } = hungChild();
        const answer = runNpmRootGlobal(() => child, 50);
        vi.advanceTimersByTime(49);
        expect(kill).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(await answer).toBeUndefined();
        expect(kill).toHaveBeenCalled();
        // On Windows killing cmd.exe leaves npm holding stdout; without letting
        // go of the pipe and the child, a short-lived process couldn't exit.
        expect(stdout.destroyed).toBe(true);
        expect(unref).toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    },
  );
});
