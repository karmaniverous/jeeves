/**
 * `runNpmRootGlobal`: npm's answer, a launch error, and a hung npm that
 * never closes its output (as a grandchild of `cmd.exe` can on Windows).
 *
 * @module
 */

import type { ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';

import spawn from 'cross-spawn';
import { describe, expect, it, vi } from 'vitest';

import { processGlobalRootDeps, runNpmRootGlobal } from './globalRoots.js';

vi.mock('cross-spawn', () => ({ default: vi.fn() }));

/** A fake child process and a launcher returning it. */
function fakeSpawn() {
  const child = Object.assign(new EventEmitter(), {
    stdout: Object.assign(new EventEmitter(), { destroy: vi.fn() }),
    kill: vi.fn(() => true),
    unref: vi.fn(),
  });
  const launch = vi.fn(() => child as unknown as ChildProcess);
  return { child, launch: launch as unknown as typeof spawn };
}

describe('runNpmRootGlobal', () => {
  it('answers with the trimmed output of a successful run, and stops its timer', async () => {
    vi.useFakeTimers();
    try {
      const { child, launch } = fakeSpawn();
      const answer = runNpmRootGlobal(launch, 1_000);
      expect(vi.getTimerCount()).toBe(1);
      child.stdout.emit('data', Buffer.from('/usr/lib/node_modules\n'));
      child.emit('close', 0);
      expect(await answer).toBe('/usr/lib/node_modules');
      expect(vi.getTimerCount()).toBe(0);
      expect(child.kill).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('answers undefined when npm cannot be launched', async () => {
    const { child, launch } = fakeSpawn();
    const answer = runNpmRootGlobal(launch, 1_000);
    child.emit('error', new Error('ENOENT'));
    child.emit('close', -4058);
    expect(await answer).toBeUndefined();
  });

  it('gives up on a hung npm after the timeout, kills it and lets go of it', async () => {
    vi.useFakeTimers();
    try {
      const { child, launch } = fakeSpawn();
      const answer = runNpmRootGlobal(launch, 50);
      vi.advanceTimersByTime(49);
      expect(child.kill).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(await answer).toBeUndefined();
      expect(child.kill).toHaveBeenCalled();
      // On Windows killing cmd.exe leaves npm holding stdout; without letting
      // go of the pipe and the child, a short-lived process couldn't exit.
      expect(child.stdout.destroy).toHaveBeenCalled();
      expect(child.unref).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('processGlobalRootDeps.npmRootGlobal', () => {
  it("launches npm and gives npm's answer", async () => {
    const { child, launch } = fakeSpawn();
    vi.mocked(spawn).mockImplementationOnce(launch);
    const answer = processGlobalRootDeps.npmRootGlobal();
    child.stdout.emit('data', Buffer.from('/usr/lib/node_modules\n'));
    child.emit('close', 0);
    expect(await answer).toBe('/usr/lib/node_modules');
    expect(vi.mocked(spawn).mock.lastCall?.slice(0, 2)).toEqual([
      'npm',
      ['root', '-g'],
    ]);
  });

  it('gives a hung npm 15 seconds', async () => {
    vi.useFakeTimers();
    try {
      const { child, launch } = fakeSpawn();
      vi.mocked(spawn).mockImplementationOnce(launch);
      const answer = processGlobalRootDeps.npmRootGlobal();
      vi.advanceTimersByTime(14_999);
      expect(child.kill).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(await answer).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
