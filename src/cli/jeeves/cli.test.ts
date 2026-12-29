/**
 * Tests for the install/uninstall filesystem adapters.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it } from 'vitest';

import { LEGACY_TOOLS_MARKERS, SOUL_MARKERS } from '../../constants/index.js';
import { parseManaged } from '../../managed/parseManaged.js';
import { useTempDir } from '../../test/tempDir.js';
import { installPlatformContent } from './installPlatformContent.js';
import { removeManagedBlockFromFile } from './uninstallHelpers.js';

describe('installPlatformContent', () => {
  let testDir: string;
  let workspacePath: string;
  let coreConfigDir: string;

  const tempDir = useTempDir('jeeves-cli-test-');
  beforeEach(() => {
    testDir = tempDir();
    workspacePath = join(testDir, 'workspace');
    coreConfigDir = join(testDir, 'config', 'jeeves-core');
    mkdirSync(workspacePath, { recursive: true });
  });

  const install = () =>
    installPlatformContent({ workspacePath, coreConfigDir, version: '1.0.0' });
  const read = (...p: string[]) => readFileSync(join(...p), 'utf-8');

  it(
    'preserves user content and is idempotent',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'An install overwrites what the user wrote in SOUL.md or AGENTS.md.',
      },
    },
    () => {
      writeFileSync(join(workspacePath, 'SOUL.md'), '# Mine\n\nUnique.\n');
      install();
      install();
      const soul = read(workspacePath, 'SOUL.md');
      expect(parseManaged(soul, SOUL_MARKERS).beforeContent).toBe(
        '# Mine\n\nUnique.',
      );
      expect(soul.split(SOUL_MARKERS.begin)).toHaveLength(2);
    },
  );

  it(
    'does not overwrite an existing core config',
    {
      meta: {
        harm: 'data-loss',
        catches:
          "An install replaces the user's core config with the defaults.",
      },
    },
    () => {
      mkdirSync(coreConfigDir, { recursive: true });
      writeFileSync(join(coreConfigDir, 'config.json'), '{"owners":["me"]}');
      install();
      expect(read(coreConfigDir, 'config.json')).toContain('"me"');
    },
  );
});

describe('removeManagedBlockFromFile', () => {
  let testDir: string;

  const tempDir = useTempDir('jeeves-uninstall-');
  beforeEach(() => {
    testDir = tempDir();
  });

  it(
    'removes a legacy TOOLS.md block and keeps user content',
    {
      meta: {
        harm: 'data-loss',
        catches:
          'Removing the managed block also removes what the user wrote around it.',
      },
    },
    () => {
      const file = join(testDir, 'TOOLS.md');
      writeFileSync(
        file,
        [
          'My tools notes.',
          '',
          `<!-- ${LEGACY_TOOLS_MARKERS.begin} | core:0.5.12 | 2026-09-01T00:00:00Z -->`,
          '## Platform',
          `<!-- ${LEGACY_TOOLS_MARKERS.end} -->`,
          '',
          'More notes.',
        ].join('\n'),
      );
      expect(removeManagedBlockFromFile(file, LEGACY_TOOLS_MARKERS)).toBe(true);
      expect(readFileSync(file, 'utf-8')).toBe(
        'My tools notes.\n\nMore notes.\n',
      );
    },
  );
});
