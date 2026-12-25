/**
 * Tool-order patch for OpenClaw builds that take the order from the keys of
 * the core tool summaries (`Object.keys(coreToolSummaries)`, 2026.9.33 and
 * later) instead of a `toolOrder` array. Pure: content in, decision out.
 *
 * @remarks
 * The site is recognized by structure, never by a variable name, because
 * 2026.11.34 is minified: an object literal whose entries up to the anchor
 * are plain `key: "text"` pairs, closed and immediately followed by a
 * declaration set to `Object.keys(<that object>)`.
 *
 * An inserted entry has an empty summary, so the prompt lists the bare tool
 * name, as the array patch does. Tools that aren't available are filtered
 * out when the prompt is built.
 *
 * @module
 */

import { allMatches, lineOf, type TextPatchResult } from './textPatch.js';

/** A string literal in any quote style. */
const STRING =
  '(?:"(?:[^"\\\\]|\\\\.)*"|\'(?:[^\'\\\\]|\\\\.)*\'|`(?:[^`\\\\]|\\\\.)*`)';

/** `<declare> <name> = {` and the plain entries that follow the brace. */
const OBJECT_START = new RegExp(
  `(?:const|let|var)\\s+([\\w$]+)\\s*=\\s*\\{((?:\\s*\\w+\\s*:\\s*${STRING}\\s*,)*)`,
  'g',
);

/** One plain entry; captures the whitespace before its key, and the key. */
const ENTRY = new RegExp(`(\\s*)(\\w+)\\s*:\\s*${STRING}\\s*,`, 'g');

/** A located summaries object. */
interface SummariesSite {
  /** Keys before the anchor, in order. */
  keysBefore: string[];
  /** Offset of the anchor's key. */
  anchorIndex: number;
  /** Whitespace before the anchor. */
  separator: string;
  /** Offset where the object's declaration starts. */
  start: number;
}

/** The declaration that takes the order from an object; captures its name. */
const KEYS_DECLARATION =
  /^\s*;\s*(?:const|let|var)\s+[\w$]+\s*=\s*Object\.keys\(([\w$]+)\)/;

/**
 * Offset just past the brace that closes the one before `from`, skipping
 * strings and templates (with their nested expressions); the end of `content` when unclosed.
 */
function endOfObject(content: string, from: number): number {
  const open = ['{'];
  for (let i = from; i < content.length; i++) {
    const c = content[i];
    const inside = open.at(-1);
    if (c === '\\') i++;
    else if (inside === '{') {
      if (c === '}') {
        open.pop();
        if (open.length === 0) return i + 1;
      } else if ('{"\'`'.includes(c)) open.push(c);
    } else if (c === inside) open.pop();
    else if (inside === '`' && content.startsWith('${', i)) {
      open.push('{');
      i++;
    }
  }
  return content.length;
}

/**
 * Whether the order is taken from the object declared as `name` whose
 * entries continue at `from`: right after it closes, a declaration is set
 * to `Object.keys(name)`.
 */
function ordersTools(content: string, name: string, from: number): boolean {
  const end = endOfObject(content, from);
  return KEYS_DECLARATION.exec(content.slice(end, end + 200))?.[1] === name;
}

/** Every summaries object in `content` that sets the tool order. */
function findSites(content: string, insertBefore: string): SummariesSite[] {
  const sites: SummariesSite[] = [];
  for (const m of allMatches(content, OBJECT_START)) {
    const [, name, body] = m;
    const entries = allMatches(body, ENTRY);
    const at = entries.findIndex(([, , key]) => key === insertBefore);
    if (at === -1) continue;
    const [, separator] = entries[at];
    const anchorIndex =
      m.index +
      m[0].length -
      body.length +
      entries[at].index +
      separator.length;
    if (!ordersTools(content, name, anchorIndex)) continue;
    sites.push({
      keysBefore: entries.slice(0, at).map(([, , key]) => key),
      anchorIndex,
      separator,
      start: m.index,
    });
  }
  return sites;
}

/**
 * Evaluate the key-order patch for one chunk: add the missing
 * `toolsToInsert` immediately before `insertBefore`.
 *
 * @remarks
 * A tool listed after the anchor needs no removal: a key repeated in an
 * object literal keeps its first position and its last value.
 *
 * @param content - Chunk content.
 * @param toolsToInsert - Tools to list ahead of the anchor, in order.
 * @param insertBefore - The anchor tool.
 * @returns `not-found` without a site, `ambiguous` with several, else
 *   `already-patched` when the tools sit directly before the anchor,
 *   `upstream-fixed` when they precede it in another arrangement, or the
 *   patch.
 */
export function evaluateSummaryKeysPatch(
  content: string,
  toolsToInsert: readonly string[],
  insertBefore: string,
): TextPatchResult {
  const sites = findSites(content, insertBefore);
  if (sites.length === 0) return { status: 'not-found' };
  if (sites.length > 1) {
    return {
      status: 'ambiguous',
      detail: `${String(sites.length)} tool summary objects (expected exactly 1)`,
    };
  }

  const [{ keysBefore, anchorIndex, separator, start }] = sites;
  const missing = toolsToInsert.filter((t) => !keysBefore.includes(t));
  if (missing.length === 0) {
    const adjacent = keysBefore.slice(-toolsToInsert.length);
    return {
      status: toolsToInsert.every((t, i) => adjacent[i] === t)
        ? 'already-patched'
        : 'upstream-fixed',
      line: lineOf(content, anchorIndex),
      snippet: content.slice(start, anchorIndex + insertBefore.length),
    };
  }

  const inserted = missing.map((t) => `${t}: "",${separator}`).join('');
  return {
    status: 'patch',
    content:
      content.slice(0, anchorIndex) + inserted + content.slice(anchorIndex),
    line: lineOf(content, anchorIndex),
    before: insertBefore,
    after: `${inserted}${insertBefore}`,
  };
}
