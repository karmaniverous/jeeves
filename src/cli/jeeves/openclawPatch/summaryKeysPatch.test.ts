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
  it('adds the tools before grep, changes nothing else, and is idempotent', () => {
    const r = evaluate(src);
    if (r.status !== 'patch') throw new Error(r.status);
    expect(r.content).toBe(withEntries(src, entries));
    expect(r.content).not.toBe(src);
    expect(r.line).toBe(line);
    expect(evaluate(r.content).status).toBe('already-patched');
  });

  it('accepts entries that carry a summary, in any quote style', () => {
    const src2 = withEntries(
      src,
      "watcher_search: 'It\\'s \"semantic\"',\r\n\t\twatcher_scan: `Scan {files}`,\r\n\t\t",
    );
    expect(evaluate(src2).status).toBe('already-patched');
  });

  it('reports upstream-fixed when the tools precede grep in another order', () => {
    const src2 = withEntries(src, 'watcher_scan: "",watcher_search: "",');
    expect(evaluate(src2).status).toBe('upstream-fixed');
  });

  it('adds only the tool that is missing', () => {
    const r = evaluate(withEntries(src, 'watcher_search: "",'));
    if (r.status !== 'patch') throw new Error(r.status);
    expect(r.content.match(/watcher_search:/g)).toHaveLength(1);
    expect(evaluate(r.content).status).toBe('already-patched');
  });

  it('is not-found when the order does not come from the summaries', () => {
    expect(evaluate(src.replace('Object.keys(', 'orderOf(')).status).toBe(
      'not-found',
    );
  });

  it('moves the tools ahead when they are listed after grep', () => {
    const r = evaluate(
      src.replace('view_image:', 'watcher_search: "",watcher_scan: "",$&'),
    );
    if (r.status !== 'patch') throw new Error(r.status);
    expect(evaluate(r.content).status).toBe('already-patched');
  });

  it('is ambiguous when the site appears twice in a chunk', () => {
    expect(evaluate(`${src}\n${src}`).status).toBe('ambiguous');
  });
});

describe('tool order from summary keys, structure', () => {
  it('patches an object that starts with grep and has a $ in its name', () => {
    const r = evaluate('const a$1={grep:`x`,ls:``};let o=Object.keys(a$1);');
    if (r.status !== 'patch') throw new Error(r.status);
    expect(r.content).toBe(
      'const a$1={watcher_search: "",watcher_scan: "",grep:`x`,ls:``};let o=Object.keys(a$1);',
    );
  });

  it.each([
    [
      'the keys are read later',
      'const a={grep:`x`,ls:``};use(1);const o=Object.keys(a);',
    ],
    [
      'an unrelated object of the same name is read',
      'const a={grep:`x`,ls:``};use(a);function f(a){if(!a){a={}};const k=Object.keys(a);return k}',
    ],
    [
      'another object is read right after it',
      'const a={grep:`x`,ls:``};const o=Object.keys(b);',
    ],
    [
      'the object never closes',
      'const a={grep:`x`,ls:`};const o=Object.keys(a);',
    ],
  ])('is not-found when %s', (_case, src) => {
    expect(evaluate(src).status).toBe('not-found');
  });

  it('is not confused by an unrelated object of the same name', () => {
    expect(
      evaluate(
        `function f(){const a={grep:\`g\`,ls:\`l\`};return 1}${MINIFIED}`,
      ).status,
    ).toBe('patch');
  });

  it.each([
    ['braces in strings', 'ls:"}",find:"${",'],
    ['an escaped quote', "ls:'\\'}',"],
    ['a nested object', 'ls:pick({a:1}),'],
    ['a template inside a template', 'ls:`${n?`}${m}`:``}}`,'],
  ])('finds the end of an object that holds %s', (_case, entry) => {
    expect(
      evaluate(`const a={grep:\`x\`,${entry}z:1};const o=Object.keys(a);`)
        .status,
    ).toBe('patch');
  });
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

  it("ignores the copy in OpenClaw's self-update recovery bundle", () => {
    fs.writeFileSync(path.join(dir, RECOVERY), READABLE);
    expect(runToolOrderPatch(dir, false).status).toBe('patched');
    expect(read('system-prompt-params-AB.mjs')).toContain('watcher_search');
    expect(read(RECOVERY)).toBe(READABLE);
    expect(runToolOrderPatch(dir, false).status).toBe('already-patched');
  });

  it('fails without writing when two loaded chunks carry the site', () => {
    fs.writeFileSync(path.join(dir, 'system-prompt-CD.mjs'), READABLE);
    expect(runToolOrderPatch(dir, false).status).toBe('error');
    expect(read('system-prompt-params-AB.mjs')).toBe(READABLE);
  });
});
