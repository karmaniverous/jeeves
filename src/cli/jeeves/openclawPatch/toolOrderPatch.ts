/**
 * Patch OpenClaw's core tool order to insert Jeeves component tools
 * (`watcher_search`, `watcher_scan`) above `grep`, so the model sees
 * semantic search tools before filesystem discovery tools.
 *
 * @remarks
 * Hoisted from `jeeves-scripts-template/src/admin/patch-tool-order.ts` and
 * `lib/patch-tool-order-utils.ts` (jeeves-core 0.7.0, #121).
 *
 * - Knows two shapes: the `toolOrder` array (OpenClaw 2026.9.6, patched
 *   here) and the keys of the core tool summaries (2026.9.33 and later,
 *   `summaryKeysPatch.ts`).
 * - Locates the site by content across every `.js` / `.mjs` chunk; zero
 *   or multiple sites abort (fail closed).
 * - Idempotent: no-ops if already patched (the tools sit immediately
 *   before the anchor, in insertion order, as this patch writes them).
 * - Reports `upstream-fixed` when OpenClaw's own order already puts
 *   every tool ahead of the anchor in some other arrangement: the patch
 *   is no longer needed and nothing is written.
 * - Safe: uninstalled tools are filtered out at prompt-build time.
 *
 * @module
 */

import {
  applyDistPlan,
  findChunks,
  type PatchLogger,
  type PatchOutcome,
} from './distPatchIo.js';
import { evaluateSummaryKeysPatch } from './summaryKeysPatch.js';
import {
  allMatches,
  lineOf,
  planAcrossFiles,
  type TextPatchResult,
} from './textPatch.js';

/** Patch name used in outcomes and log lines. */
export const TOOL_ORDER_PATCH_NAME = 'tool-order';

/** Tools to insert, in order. */
export const TOOL_ORDER_TOOLS_TO_INSERT = ['watcher_search', 'watcher_scan'];

/**
 * Insert before this tool. Also the cheap prefilter: a chunk that doesn't
 * name it can't hold the site.
 */
export const TOOL_ORDER_INSERT_BEFORE = 'grep';

/** Every `toolOrder = [` assignment (same shape `parseToolOrder` matches). */
const TOOL_ORDER_SITE = /toolOrder\s*=\s*\[/g;

/** Matches a single- or double-quoted string literal token. */
const QUOTED = /^(["'])(.*)\1$/;

/**
 * One `toolOrder` element: `raw` is the source token exactly as written
 * (a string literal or an identifier such as `AUTOMATIONS_TOOL_NAME`);
 * `name` is the unquoted form used for comparison.
 */
interface ToolOrderEntry {
  raw: string;
  name: string;
}

/** Quote a tool name for insertion as a new string-literal entry. */
export function quoteTool(name: string): string {
  return `"${name}"`;
}

/**
 * Parse the `toolOrder` array from file content.
 *
 * @returns The full match string, any declaration keyword prefix, the raw
 *   entries (verbatim tokens plus unquoted names), and the tool names; or
 *   `null` when no `toolOrder` assignment is present.
 */
export function parseToolOrder(content: string): {
  match: string;
  prefix: string;
  entries: ToolOrderEntry[];
  tools: string[];
} | null {
  // Capture an optional declaration keyword (const/let/var) before toolOrder.
  const re = /(?:(const|let|var)\s+)?toolOrder\s*=\s*\[([\s\S]*?)\]/;
  const m = re.exec(content);

  if (!m) return null;

  const prefix = m[1] ? `${m[1]} ` : '';
  const entries = m[2]
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((raw) => ({ raw, name: QUOTED.exec(raw)?.[2] ?? raw }));

  return {
    match: m[0],
    prefix,
    entries,
    tools: entries.map((e) => e.name),
  };
}

/**
 * Build the patched `toolOrder` array string from raw source tokens,
 * written verbatim (tab-indented, one token per line). Callers quote new
 * entries with {@link quoteTool}; existing tokens pass through as-is so
 * identifier entries stay identifiers.
 */
export function buildToolOrderString(
  prefix: string,
  tokens: readonly string[],
): string {
  const body = tokens.map((t) => `\t\t${t}`).join(',\n');
  return `${prefix}toolOrder = [\n${body}\n\t]`;
}

/**
 * Where the tools stand relative to the anchor in a parsed `toolOrder`.
 *
 * @returns `patched` when they sit immediately before the anchor in
 *   insertion order (this patch's own output); `ahead` when all of them
 *   precede the anchor in some other arrangement (OpenClaw already ranks
 *   them first); `needed` otherwise (a tool is missing or after the
 *   anchor).
 */
function placement(
  tools: readonly string[],
  toolsToInsert: readonly string[],
  insertBefore: string,
): 'patched' | 'ahead' | 'needed' {
  const anchor = tools.indexOf(insertBefore);
  const positions = toolsToInsert.map((t) => tools.indexOf(t));
  if (anchor === -1 || positions.some((p) => p === -1 || p > anchor)) {
    return 'needed';
  }
  const adjacent = positions.every(
    (p, i) => p === anchor - toolsToInsert.length + i,
  );
  return adjacent ? 'patched' : 'ahead';
}

/**
 * Evaluate the tool-order patch for one chunk: insert `toolsToInsert`
 * immediately before `insertBefore`. A chunk without a `toolOrder` array is
 * judged by {@link evaluateSummaryKeysPatch}. Several arrays (or an
 * unparseable array or a missing anchor) is ambiguous so the caller fails
 * closed. The tools
 * already immediately before the anchor is already patched (idempotent);
 * all of them ahead of the anchor in another arrangement is
 * upstream-fixed; otherwise any existing copies are moved into place.
 */
export function evaluateToolOrderPatch(
  content: string,
  toolsToInsert: readonly string[],
  insertBefore: string,
): TextPatchResult {
  const sites = allMatches(content, TOOL_ORDER_SITE);
  if (sites.length === 0) {
    return evaluateSummaryKeysPatch(content, toolsToInsert, insertBefore);
  }
  if (sites.length > 1) {
    return {
      status: 'ambiguous',
      detail: `${String(sites.length)} toolOrder arrays (expected exactly 1)`,
    };
  }

  const parsed = parseToolOrder(content);
  if (!parsed) {
    return {
      status: 'ambiguous',
      detail: 'toolOrder array could not be parsed',
    };
  }

  const index = content.indexOf(parsed.match);
  const line = lineOf(content, index);

  const where = placement(parsed.tools, toolsToInsert, insertBefore);
  if (where === 'patched') {
    return { status: 'already-patched', line, snippet: parsed.match };
  }
  if (where === 'ahead') {
    return { status: 'upstream-fixed', line, snippet: parsed.match };
  }

  const cleaned = parsed.entries.filter((e) => !toolsToInsert.includes(e.name));
  const anchor = cleaned.findIndex((e) => e.name === insertBefore);
  if (anchor === -1) {
    return {
      status: 'ambiguous',
      detail: `anchor tool "${insertBefore}" not found in toolOrder`,
    };
  }

  const raws = cleaned.map((e) => e.raw);
  const after = buildToolOrderString(parsed.prefix, [
    ...raws.slice(0, anchor),
    ...toolsToInsert.map(quoteTool),
    ...raws.slice(anchor),
  ]);
  return {
    status: 'patch',
    content:
      content.slice(0, index) +
      after +
      content.slice(index + parsed.match.length),
    line,
    before: parsed.match,
    after,
  };
}

/**
 * Run the tool-order patch against a resolved OpenClaw dist directory.
 *
 * @remarks
 * Fails loudly (a `not-found` or `error` outcome) when the patch
 * site cannot be located, e.g. against an unknown OpenClaw version
 * shape (Decision 70.3). `--dry-run` writes nothing.
 *
 * @param distDir - Resolved OpenClaw dist directory.
 * @param dryRun - When true, nothing is written.
 * @param logger - Where progress lines go (default: the console).
 * @returns A structured outcome.
 */
export function runToolOrderPatch(
  distDir: string,
  dryRun: boolean,
  logger?: PatchLogger,
): PatchOutcome {
  const results = findChunks(distDir, TOOL_ORDER_INSERT_BEFORE).map((c) => ({
    file: c.file,
    result: evaluateToolOrderPatch(
      c.content,
      TOOL_ORDER_TOOLS_TO_INSERT,
      TOOL_ORDER_INSERT_BEFORE,
    ),
  }));

  const plan = planAcrossFiles(results);
  return applyDistPlan(TOOL_ORDER_PATCH_NAME, distDir, plan, dryRun, logger);
}
