/**
 * `markdownPlugin()`: a Rollup and Vite/Vitest plugin that imports an
 * unqueried `.md` file as a module whose default export is the file's text.
 * Reads the file from disk (UTF-8); Node only.
 *
 * @remarks
 * Typed with its own structural type ({@link MarkdownPlugin}), which both
 * Rollup's and Vite's `Plugin` accept, so neither becomes a dependency (spec
 * Decision 103). A queried id (`foo.md?raw`, `?url`) keeps its bundler
 * meaning and is left alone, as is a `\0` virtual id. A leading UTF-8 BOM
 * is removed; every other byte is kept, CRLF included.
 *
 * @module
 */

import { readFileSync } from 'node:fs';

/**
 * Structural plugin type accepted by Rollup's and Vite's `Plugin`.
 */
export interface MarkdownPlugin {
  /** Plugin name, `jeeves-markdown`. */
  name: 'jeeves-markdown';
  /**
   * Turn a `.md` id into a string module.
   *
   * @param code - The bundler's loaded source (ignored: the file is read).
   * @param id - Module id.
   * @returns The module (`export default "<JSON-encoded text>";`, no
   *   source map), or `null` for any other id.
   */
  transform: (
    code: string,
    id: string,
  ) => {
    /** ES module source: `export default "<JSON-encoded text>";`. */
    code: string;
    /** Always `null`: the module maps to no source. */
    map: null;
  } | null;
}

const BOM = '\uFEFF';

/**
 * Whether an id is an unqueried `.md` file on disk.
 *
 * @param id - Module id.
 * @returns True for `…/foo.md`; false for `foo.md?raw`, a `\0` virtual
 *   id, `foo.MD` (the extension is case-sensitive) or any other id.
 */
const isMarkdownId = (id: string): boolean =>
  !id.startsWith('\0') && !id.includes('?') && id.endsWith('.md');

/**
 * Module source exporting `text` as its default export.
 *
 * @param text - File text.
 * @returns ES module source.
 */
export const markdownModule = (text: string): string =>
  `export default ${JSON.stringify(text.startsWith(BOM) ? text.slice(1) : text)};\n`;

/**
 * Create the plugin.
 *
 * @returns A plugin for Rollup (`plugins: [markdownPlugin()]`) or
 *   Vite/Vitest (the same).
 */
export function markdownPlugin(): MarkdownPlugin {
  return {
    name: 'jeeves-markdown',
    transform(_code, id) {
      if (!isMarkdownId(id)) return null;
      return { code: markdownModule(readFileSync(id, 'utf8')), map: null };
    },
  };
}
