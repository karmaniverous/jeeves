/**
 * Tests for `consumerSliceNotices`: the slices `jeeves uninstall` leaves in
 * `<configRoot>/jeeves-*\/config.json`, with injected ports and once on a
 * real temp dir.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { useTempDir } from '../../../../test/tempDir.js';
import { consumerSliceNotices } from './uninstallNotice.js';

const ALPHA = 'jeeves-alpha-openclaw';
const BETA = 'jeeves-beta-openclaw';

const notice = (id: string, path: string) =>
  `consumers.${id} in ${path} was left in place; remove it there if it is no longer needed.`;

describe('consumerSliceNotices (ports)', () => {
  it('names each slice of the given plugins, skipping what it cannot read', () => {
    const root = '/cfg';
    const files: Record<string, string> = {
      [join(root, 'jeeves-server', 'config.json')]: JSON.stringify({
        consumers: { [ALPHA]: {}, [BETA]: { k: 1 }, other: {} },
      }),
      [join(root, 'jeeves-meta', 'config.json')]: JSON.stringify({
        consumers: { [BETA]: {} },
      }),
      [join(root, 'jeeves-bad', 'config.json')]: '{',
      [join(root, 'jeeves-array', 'config.json')]: '[]',
      [join(root, 'jeeves-plain', 'config.json')]: '{"port":1}',
      [join(root, 'other', 'config.json')]: JSON.stringify({
        consumers: { [ALPHA]: {} },
      }),
    };
    const listed: string[] = [];
    const notices = consumerSliceNotices(root, [ALPHA, BETA], {
      listDir: (path) => {
        listed.push(path);
        return [
          'other',
          'jeeves-server',
          'jeeves-meta',
          'jeeves-bad',
          'jeeves-array',
          'jeeves-plain',
          'jeeves-missing',
        ];
      },
      readText: (path) => files[path],
    });
    expect(listed).toEqual([root]);
    expect(notices).toEqual([
      notice(BETA, join(root, 'jeeves-meta', 'config.json')),
      notice(ALPHA, join(root, 'jeeves-server', 'config.json')),
      notice(BETA, join(root, 'jeeves-server', 'config.json')),
    ]);
  });
});

describe('consumerSliceNotices (node fs)', () => {
  const dir = useTempDir('jeeves-uninstall-notice-');

  it('reads jeeves-*/config.json under the config root', () => {
    const server = join(dir(), 'jeeves-server');
    mkdirSync(server);
    writeFileSync(
      join(server, 'config.json'),
      JSON.stringify({ consumers: { [ALPHA]: { k: 'v' } } }),
    );
    mkdirSync(join(dir(), 'jeeves-empty'));
    expect(consumerSliceNotices(dir(), [ALPHA])).toEqual([
      notice(ALPHA, join(server, 'config.json')),
    ]);
  });

  it('returns nothing for a missing config root', () => {
    expect(consumerSliceNotices(join(dir(), 'missing'), [ALPHA])).toEqual([]);
  });
});
