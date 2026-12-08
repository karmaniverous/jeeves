/**
 * Plugin catalog tools take the shared tool settings (Decisions 123, 127):
 * `timeoutMs`, `defaults` and `fixed`, checked when the toolset is built.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { defineCatalog } from '../catalog/defineCatalog.js';
import { standardEntries } from '../catalog/standardEntries.js';
import { makeTestDescriptor } from '../test/makeTestDescriptor.js';
import { createPluginToolset } from './createPluginToolset.js';
import { DEFAULT_FETCH_TIMEOUT_MS } from './http.js';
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
    body: z.object({
      reason: z.string().optional(),
      mode: z.enum(['now', 'queue']).default('now'),
    }),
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

const bodyOf = (fetchMock: ReturnType<typeof stubFetch>) =>
  JSON.parse(fetchMock.mock.calls[0][1]?.body as string) as unknown;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('createPluginToolset: shared tool settings', () => {
  it('aborts a call after the tool timeoutMs', async () => {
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
  });

  it('keeps the status probe at 5 s', async () => {
    stubFetch();
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const tools = createPluginToolset(descriptor, { catalog });
    const status = tools.find((t) => t.name === 'runner_status');
    await status?.execute('1', {});
    expect(timeout).toHaveBeenCalledWith(5000);
  });

  it('keeps the default timeout without one', async () => {
    stubFetch();
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const tools = createPluginToolset(descriptor, {
      catalog,
      tools: { triggerJob: true },
    });
    await trigger(tools).execute('1', { id: 'j1' });
    expect(timeout).toHaveBeenCalledWith(DEFAULT_FETCH_TIMEOUT_MS);
  });

  it('keeps the default timeout for an explicit timeoutMs: undefined', async () => {
    stubFetch();
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const tools = createPluginToolset(descriptor, {
      catalog,
      tools: { triggerJob: { timeoutMs: undefined } },
    });
    const result = await trigger(tools).execute('1', { id: 'j1' });
    expect(result.isError).toBeFalsy();
    expect(timeout).toHaveBeenCalledWith(DEFAULT_FETCH_TIMEOUT_MS);
  });

  it.each([0, -5, 1.5])('refuses timeoutMs %j', (timeoutMs) => {
    expect(() =>
      createPluginToolset(descriptor, {
        catalog,
        tools: { triggerJob: { timeoutMs } },
      }),
    ).toThrow();
  });

  it('fills defaults the caller omits, lets the caller override them, and always sends fixed', async () => {
    const fetchMock = stubFetch();
    const tools = createPluginToolset(descriptor, {
      catalog,
      tools: {
        triggerJob: { defaults: { reason: 'agent' }, fixed: { mode: 'queue' } },
      },
    });
    const tool = trigger(tools);
    const parameters = tool.parameters as {
      properties: Record<string, unknown>;
      required?: string[];
    };
    expect(parameters.properties).not.toHaveProperty('mode');
    expect(parameters.required).toEqual(['id']);

    await tool.execute('1', { id: 'j1', mode: 'now' });
    expect(bodyOf(fetchMock)).toEqual({ reason: 'agent', mode: 'queue' });

    fetchMock.mockClear();
    await tool.execute('2', { id: 'j1', reason: 'mine' });
    expect(bodyOf(fetchMock)).toEqual({ reason: 'mine', mode: 'queue' });
  });

  it('leaves an omitted defaulted field off the request', async () => {
    const fetchMock = stubFetch();
    const tools = createPluginToolset(descriptor, {
      catalog,
      tools: { triggerJob: true },
    });
    const tool = trigger(tools);
    expect((tool.parameters as { required?: string[] }).required).toEqual([
      'id',
    ]);
    const result = await tool.execute('1', { id: 'j1' });
    expect(result.isError).toBeFalsy();
    expect(bodyOf(fetchMock)).toEqual({});
  });

  it.each([
    [{ defaults: { nope: 1 } }, 'defaults parameter "nope" is not a parameter'],
    [{ fixed: { nope: 1 } }, 'fixed parameter "nope" is not a parameter'],
    [
      { defaults: { mode: 'now' }, fixed: { mode: 'queue' } },
      '"mode" is in both defaults and fixed',
    ],
  ])('throws when the toolset is built for %j', (settings, message) => {
    expect(() =>
      createPluginToolset(descriptor, {
        catalog,
        tools: { triggerJob: settings },
      }),
    ).toThrow(message);
  });
});
