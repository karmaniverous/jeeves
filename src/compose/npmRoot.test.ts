/**
 * `runNpmRootGlobal`: npm's answer, a launch error, and a hung npm that
 * never closes its output (as a grandchild of `cmd.exe` can on Windows).
 *
 * @module
 */

import type { ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';

import type spawn from 'cross-spawn';
import { describe, expect, it, vi } from 'vitest';

import { runNpmRootGlobal } from './globalRoots.js';

/** A fake child process and a launcher returning it. */
function fakeSpawn() {
  const child = Object.assign(new EventEmitter(), {
    stdout: new EventEmitter(),
    kill: vi.fn(() => true),
  });
  const launch = vi.fn(() => child as unknown as ChildProcess);
  return { child, launch: launch as unknown as typeof spawn };
}

describe('runNpmRootGlobal', () => {
  it('answers with the trimmed output of a successful run', async () => {
    const { child, launch } = fakeSpawn();
    const answer = runNpmRootGlobal(launch, 1_000);
    child.stdout.emit('data', Buffer.from('/usr/lib/node_modules\n'));
    child.emit('close', 0);
    expect(await answer).toBe('/usr/lib/node_modules');
  });

  it('answers undefined when npm cannot be launched', async () => {
    const { child, launch } = fakeSpawn();
    const answer = runNpmRootGlobal(launch, 1_000);
    child.emit('error', new Error('ENOENT'));
    child.emit('close', -4058);
    expect(await answer).toBeUndefined();
  });

  it('gives up on a hung npm after the timeout and kills it', async () => {
    const { child, launch } = fakeSpawn();
    const started = Date.now();
    expect(await runNpmRootGlobal(launch, 50)).toBeUndefined();
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(child.kill).toHaveBeenCalled();
  });
});
