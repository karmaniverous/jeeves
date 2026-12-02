import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { type Plugin as RollupPlugin, rollup } from 'rollup';
import { afterAll, describe, expect, it } from 'vitest';
import type { Plugin as VitePlugin } from 'vitest/config';

import { markdownModule, markdownPlugin } from './markdownPlugin.js';

const BOM = '\uFEFF';

/** Text no template-literal or naive string escaping survives. */
const TRICKY = [
  '---',
  'name: x',
  '---',
  '# Title `code` and ``fence``',
  'Template ${notAVariable} and $ alone; backslash \\ and \\n literal.',
  'Quotes \' " and non-ASCII: § é 日本 🎩',
  `Line separator \u2028 and paragraph separator \u2029.`,
  'CRLF line\r\nnext line\r\n',
].join('\n');

const dir = mkdtempSync(join(tmpdir(), 'jeeves-md-'));
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** Write a temporary `.md` file and return its path. */
const md = (name: string, text: string): string => {
  const path = join(dir, name);
  writeFileSync(path, text, 'utf8');
  return path;
};

/** Evaluate module source and return its default export. */
const evaluate = async (code: string): Promise<unknown> => {
  const mod = (await import(
    `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  )) as { default: unknown };
  return mod.default;
};

describe('markdownPlugin', () => {
  const plugin = markdownPlugin();

  it('is named and assignable to Rollup and Vite plugins', () => {
    const asRollup: RollupPlugin = plugin;
    const asVite: VitePlugin = plugin;
    expect(asRollup.name).toBe('jeeves-markdown');
    expect(asVite.name).toBe('jeeves-markdown');
  });

  it.each([
    ['tricky text', TRICKY, TRICKY],
    ['a leading BOM (removed)', `${BOM}# Hi\n`, '# Hi\n'],
    ['a BOM elsewhere (kept)', `# Hi ${BOM}\n`, `# Hi ${BOM}\n`],
    ['an empty file', '', ''],
  ])('exports %s exactly', async (_label, text, expected) => {
    const id = md('t.md', text);
    const result = plugin.transform('ignored', id);
    expect(result).not.toBeNull();
    expect(result?.map).toBeNull();
    expect(await evaluate(result?.code ?? '')).toBe(expected);
  });

  it('reads the file, not the loaded code', async () => {
    const id = md('read.md', 'from disk\n');
    const result = plugin.transform('from the bundler', id);
    expect(await evaluate(result?.code ?? '')).toBe('from disk\n');
  });

  it.each([
    'foo.md?raw',
    'foo.md?url',
    'foo.md?as=x.md',
    '\0virtual.md',
    'foo.MD',
    'foo.mdx',
    'foo.ts',
    'foo.md.ts',
    'README',
  ])('leaves %s alone', (id) => {
    expect(plugin.transform('', id)).toBeNull();
  });

  it('builds module source with a trailing newline', () => {
    expect(markdownModule('a')).toBe('export default "a";\n');
  });
});

describe('markdownPlugin in a Rollup build', () => {
  it('bundles a .md import to exactly its text', async () => {
    md('content.md', TRICKY);
    const entry = md(
      'entry.js',
      "import text from './content.md';\nexport default text;\n",
    );
    const bundle = await rollup({ input: entry, plugins: [markdownPlugin()] });
    const { output } = await bundle.generate({ format: 'esm' });
    await bundle.close();
    expect(await evaluate(output[0].code)).toBe(TRICKY);
  });
});

describe('markdownPlugin in Vitest', () => {
  it('imports a .md file through this config as exactly its text', async () => {
    const path = md('vitest.md', `${BOM}${TRICKY}`);
    const mod = (await import(/* @vite-ignore */ pathToFileURL(path).href)) as {
      default: string;
    };
    expect(mod.default).toBe(TRICKY);
  });
});
