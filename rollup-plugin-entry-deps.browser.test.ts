import type { OutputBundle, PluginContext } from 'rollup';
import { describe, expect, it, vi } from 'vitest';

import {
  entryDependencyGuardPlugin,
  isNodeBuiltin,
} from './rollup-plugin-entry-deps.js';

const chunk = (name: string, imports: string[], isEntry = true) => ({
  type: 'chunk',
  name,
  fileName: isEntry ? `${name}.js` : `chunks/${name}.js`,
  isEntry,
  imports,
  dynamicImports: [],
});

const bundleOf = (...chunks: ReturnType<typeof chunk>[]) =>
  Object.fromEntries(
    chunks.map((c) => [c.fileName, c]),
  ) as unknown as OutputBundle;

/** Run the guard over a bundle; returns the `this.error` spy. */
const run = (bundle: OutputBundle, browserSafe?: readonly string[]) => {
  const error = vi.fn();
  const plugin = entryDependencyGuardPlugin(
    { dependencies: { zod: '^4' } },
    {},
    browserSafe,
  );
  const hook = plugin.generateBundle as (
    this: PluginContext,
    options: unknown,
    bundle: OutputBundle,
  ) => void;
  hook.call({ error } as unknown as PluginContext, {}, bundle);
  return error;
};

describe('isNodeBuiltin', () => {
  it.each(['node:fs', 'node:test', 'fs', 'fs/promises', 'path', 'module'])(
    '%s is a built-in',
    (id) => {
      expect(isNodeBuiltin(id)).toBe(true);
    },
  );

  it.each(['zod', 'fs-extra', '@scope/fs', './fs.js', 'nodemon'])(
    '%s is not',
    (id) => {
      expect(isNodeBuiltin(id)).toBe(false);
    },
  );
});

describe('entryDependencyGuardPlugin: browser-safe entry points', () => {
  it('passes a browser-safe entry point with no built-ins', () => {
    expect(
      run(bundleOf(chunk('content/index', ['zod'])), ['content/index']),
    ).not.toHaveBeenCalled();
  });

  it('fails a browser-safe entry point that imports a built-in', () => {
    const error = run(
      bundleOf(chunk('content/index', ['node:fs', 'path', 'node:fs'])),
      ['content/index'],
    );
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining(
        'content/index (browser-safe) imports Node built-ins: node:fs, path',
      ),
    );
  });

  it('follows shared chunks', () => {
    const error = run(
      bundleOf(
        chunk('content/index', ['chunks/shared.js']),
        chunk('shared', ['node:os'], false),
      ),
      ['content/index'],
    );
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining(
        'content/index (browser-safe) imports Node built-ins: node:os',
      ),
    );
  });

  it('lets other entry points import built-ins', () => {
    expect(
      run(
        bundleOf(chunk('index', ['node:fs']), chunk('content/index', ['zod'])),
        ['content/index'],
      ),
    ).not.toHaveBeenCalled();
  });

  it('checks no entry point by default', () => {
    expect(
      run(bundleOf(chunk('content/index', ['node:fs']))),
    ).not.toHaveBeenCalled();
  });
});
