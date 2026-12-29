import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { init, resetInit } from '../init';

const svc = vi.hoisted(() => ({
  install: vi.fn(() => ({ existing: false, message: 'installed' })),
  uninstall: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  restart: vi.fn(),
  status: vi.fn(() => 'running'),
  statusDetail: vi.fn(() => ({
    state: 'running',
    installed: true,
    running: true,
    scope: 'system',
    unit: 'jeeves-watcher.service',
  })),
}));

vi.mock('../service/createServiceManager', () => ({
  createServiceManager: () => svc,
}));

import { makeTestDescriptor } from '../test/makeTestDescriptor';
import { createPluginToolset } from './createPluginToolset';

describe('createPluginToolset', () => {
  let testDir: string;

  beforeEach(() => {
    testDir = mkdtempSync(join(tmpdir(), 'jeeves-pts-test-'));
    const configDir = join(testDir, 'config');
    mkdirSync(join(configDir, 'jeeves-watcher'), { recursive: true });
    init({ workspacePath: join(testDir, 'workspace'), configRoot: configDir });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetInit();
    rmSync(testDir, { recursive: true, force: true });
  });

  describe('error paths', () => {
    const tool = (n: string) =>
      createPluginToolset(makeTestDescriptor(), {}).find((t) => t.name === n)!;

    it(
      'status tool reports a non-OK HTTP response',
      {
        meta: {
          harm: 'silent-failure',
          catches:
            'The status tool tells the agent that a failing service is healthy.',
        },
      },
      async () => {
        vi.stubGlobal(
          'fetch',
          vi.fn(() => Promise.resolve(new Response('boom', { status: 500 }))),
        );
        const result = await tool('watcher_status').execute('id', {});
        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('HTTP 500: boom');
      },
    );
  });

  describe('service tool', () => {
    const serviceTool = () =>
      createPluginToolset(makeTestDescriptor(), {}).find(
        (t) => t.name === 'watcher_service',
      )!;

    it.each(['install', 'uninstall', 'start', 'stop', 'restart'] as const)(
      'runs %s',
      {
        meta: {
          harm: 'outage',
          catches:
            'The service tool runs another action than the one asked for, such as stop instead of restart.',
        },
      },
      async (action) => {
        const result = await serviceTool().execute('id', { action });
        expect(svc[action]).toHaveBeenCalled();
        expect(result.isError).toBeFalsy();
      },
    );

    it(
      'reports a failing action',
      {
        meta: {
          harm: 'silent-failure',
          catches:
            'The service tool tells the agent that a restart worked although it failed.',
        },
      },
      async () => {
        svc.start.mockImplementationOnce(() => {
          throw new Error('nope');
        });
        const result = await serviceTool().execute('id', { action: 'start' });
        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('Service start failed: nope');
      },
    );
  });
});
