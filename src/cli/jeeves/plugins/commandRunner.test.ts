import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';

import { afterEach, describe, expect, it, vi } from 'vitest';

import type { CommandFailedError } from './commandRunner.js';
import { runChecked, spawnCommandRunner } from './commandRunner.js';
import { failed, fakeRunner } from './fakePorts.js';

/** Minimal fake ChildProcess. */
class FakeChild extends EventEmitter {
  stdout = new PassThrough();
  stderr = new PassThrough();
}

const spawnMock = vi.hoisted(() => vi.fn());
vi.mock('cross-spawn', () => ({ default: spawnMock }));

afterEach(() => {
  spawnMock.mockReset();
  vi.restoreAllMocks();
});

describe('runChecked', () => {
  it.each(['stdout', 'stderr'] as const)(
    'redacts secrets that a failed command prints on %s',
    {
      meta: {
        harm: 'secrets',
        catches: 'A failed openclaw command prints the key it was given.',
      },
    },
    async (stream) => {
      const fake = fakeRunner({
        openclaw: { ...failed(''), [stream]: 'bad value s3cr3t' },
      });
      const err = (await runChecked(
        fake.runner,
        'openclaw',
        ['config', 'get', 's3cr3t'],
        { redact: ['s3cr3t'] },
      ).catch((e: unknown) => e)) as CommandFailedError;
      expect(err.message).not.toContain('s3cr3t');
      expect(err.result[stream]).toBe('bad value <redacted>');
    },
  );
});

describe('spawnCommandRunner', () => {
  it(
    'buffers and redacts echoed output when secrets are present',
    {
      meta: {
        harm: 'secrets',
        catches: 'A key that arrives in two pieces of output is printed.',
      },
    },
    async () => {
      const child = new FakeChild();
      spawnMock.mockReturnValue(child);
      const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
      vi.spyOn(process.stderr, 'write').mockReturnValue(true);
      const pending = spawnCommandRunner('openclaw', ['x'], {
        echo: true,
        redact: ['s3cr3t'],
      });
      child.stdout.write('set s3');
      child.stdout.write('cr3t ok');
      expect(write).not.toHaveBeenCalled();
      child.emit('close', 0);
      const result = await pending;
      expect(write).toHaveBeenCalledWith('set <redacted> ok');
      expect(result.stdout).toBe('set s3cr3t ok');
    },
  );

  it(
    'treats a signal kill as failure',
    {
      meta: {
        harm: 'silent-failure',
        catches: 'An install that the system killed counts as done.',
      },
    },
    async () => {
      const child = new FakeChild();
      spawnMock.mockReturnValue(child);
      const pending = spawnCommandRunner('openclaw', []);
      child.emit('close', null);
      await expect(pending).resolves.toMatchObject({ exitCode: 1 });
    },
  );
});
