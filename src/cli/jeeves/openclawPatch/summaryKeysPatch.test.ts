import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  evaluateToolOrderPatch,
  runToolOrderPatch,
  TOOL_ORDER_INSERT_BEFORE,
  TOOL_ORDER_TOOLS_TO_INSERT,
} from './toolOrderPatch.js';

/** From dist/system-prompt-params--jK-y4z4.mjs (2026.9.37), shortened. */
const READABLE = [
  'function buildSystemPromptToolLines(params) {',
  '\tconst coreToolSummaries = {',
  '\t\tread: "Read files",',
  '\t\tapply_patch: "Patch files",',
  '\t\tgrep: "Search file contents",',
  '\t\tfind: "Find files by glob",',
  '\t\texec: params.codeModeActive ? "Run JavaScript" : "Run shell",',
  '\t\t[AUTOMATIONS_TOOL_NAME]: "Schedule/wake.",',
  '\t\tview_image: ""',
  '\t};',
  '\tconst toolOrder = Object.keys(coreToolSummaries);',
  '',
].join('\n');

/**
 * From dist/system-prompt-B4Iip9aF.mjs (2026.11.34), shortened, after a
 * decoy like the object in dist/cli-backend-ChYIhG48.mjs.
 */
const MINIFIED =
  'const CAPABILITIES={read:`read`,grep:`read`,write:`write`};' +
  'function buildSystemPromptToolLines(e){const{visibleTools:t,availableTools:n}=e;' +
  'const a={read:`Read files`,apply_patch:`Patch files`,grep:`Search file contents`,find:`Find files by glob`,' +
  'exec:e.codeModeActive?`Run JavaScript`:`Run shell`,sessions_spawn:`Spawn${n.has(`agents_list`)?`, not agents_list`:``}.`,' +
  '[AUTOMATIONS_TOOL_NAME]:`Schedule/wake.`,view_image:``};' +
  'const o=Object.keys(a);const s={...a,wait:`Resume`};return o}';

const evaluate = (content: string) =>
  evaluateToolOrderPatch(
    content,
    TOOL_ORDER_TOOLS_TO_INSERT,
    TOOL_ORDER_INSERT_BEFORE,
  );

/** `content` with the two entries written before its summaries' `grep`. */
const withEntries = (content: string, entries: string): string =>
  content.replace(/grep:(?=[ `]*["`]?Search)/, `${entries}grep:`);

describe.each([
  [
    '2026.9.37',
    READABLE,
    'watcher_search: "",\n\t\twatcher_scan: "",\n\t\t',
    5,
  ],
  ['2026.11.34', MINIFIED, 'watcher_search: "",watcher_scan: "",', 1],
])('tool order from summary keys, %s shape', (_version, src, entries, line) => {
  it(
    'adds the tools before grep, changes nothing else, and is idempotent',
    {
      meta: {
        harm: 'outage',
        catches:
          "The patch damages OpenClaw's code, or adds its text again on every run, so the gateway fails to start.",
      },
    },
    () => {
      const r = evaluate(src);
      if (r.status !== 'patch') throw new Error(r.status);
      expect(r.content).toBe(withEntries(src, entries));
      expect(r.content).not.toBe(src);
      expect(r.line).toBe(line);
      expect(evaluate(r.content).status).toBe('already-patched');
    },
  );
});

describe('runToolOrderPatch on a dist that takes the order from summary keys', () => {
  const RECOVERY = 'package-update-activation-recovery.mjs';
  let dir: string;
  const read = (file: string): string =>
    fs.readFileSync(path.join(dir, file), 'utf8');

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'summary-keys-dist-'));
    fs.writeFileSync(path.join(dir, 'system-prompt-params-AB.mjs'), READABLE);
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it(
    "ignores the copy in OpenClaw's self-update recovery bundle",
    {
      meta: {
        harm: 'broken-upgrade',
        catches:
          'The copy that an OpenClaw update leaves behind counts as a second site, so the patch fails after every update.',
      },
    },
    () => {
      fs.writeFileSync(path.join(dir, RECOVERY), READABLE);
      expect(runToolOrderPatch(dir, false).status).toBe('patched');
      expect(read('system-prompt-params-AB.mjs')).toContain('watcher_search');
      expect(read(RECOVERY)).toBe(READABLE);
      expect(runToolOrderPatch(dir, false).status).toBe('already-patched');
    },
  );

  it(
    'fails without writing when two loaded chunks carry the site',
    {
      meta: {
        harm: 'outage',
        catches:
          "The patch changes the wrong one of two matching files of OpenClaw's code.",
      },
    },
    () => {
      fs.writeFileSync(path.join(dir, 'system-prompt-CD.mjs'), READABLE);
      expect(runToolOrderPatch(dir, false).status).toBe('error');
      expect(read('system-prompt-params-AB.mjs')).toBe(READABLE);
    },
  );
});
