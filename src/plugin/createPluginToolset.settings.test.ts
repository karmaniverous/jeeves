/**
 * Plugin catalog tools take their own `timeoutMs` (Decisions 123, 127).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { defineCatalog } from '../catalog/defineCatalog.js';
import { standardEntries } from '../catalog/standardEntries.js';
import { makeTestDescriptor } from '../test/makeTestDescriptor.js';
import { createPluginToolset } from './createPluginToolset.js';
import type { ToolDescriptor } from './types.js';

vi.mock('../service/createServiceManager', () => ({
  createServiceManager: () => ({}),
}));

const catalog = defineCatalog([
  ...standardEntries('runner', { auth: { config: 'none' } }),
  {
    name: 'triggerJob',
    method: 'POST',
    path: '/jobs/:id/run',
    description: 'Run a job and wait for it.',
    params: z.object({ id: z.string() }),
    response: z.object({ ok: z.boolean() }),
    auth: 'none',
    kind: 'write',
  },
]);

const descriptor = makeTestDescriptor({ name: 'runner', defaultPort: 1937 });

function stubFetch() {
  const fetchMock = vi.fn<
    (input: string, init?: RequestInit) => Promise<Response>
  >(() =>
    Promise.resolve(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    ),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const trigger = (tools: ToolDescriptor[]) => {
  const tool = tools.find((t) => t.name === 'runner_trigger_job');
  if (!tool) throw new Error('no runner_trigger_job');
  return tool;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('createPluginToolset: shared tool settings', () => {
  it(
    'aborts a call after the tool timeoutMs',
    {
      meta: {
        harm: 'unwanted-run',
        catches:
          'A long call is given up at the default time instead of its own, and the agent does it a second time.',
      },
    },
    async () => {
      stubFetch();
      const timeout = vi.spyOn(AbortSignal, 'timeout');
      const tools = createPluginToolset(descriptor, {
        catalog,
        tools: {
          triggerJob: { inputAliases: { id: 'jobId' }, timeoutMs: 1_800_000 },
        },
      });
      await trigger(tools).execute('1', { jobId: 'j1' });
      expect(timeout).toHaveBeenCalledWith(1_800_000);
    },
  );
});
