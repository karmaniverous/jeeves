/**
 * 0.14.0 baseline for catalog tool definitions (0.15.0 row W1): with no
 * defaulted field and no presets, `catalogToolDefinition` builds exactly
 * what 0.14.0 built.
 *
 * @remarks
 * `toolDefinitions-0.14.0.json` was written by 0.14.0's
 * `catalogToolDefinition` from {@link toolFixtureCatalog}, before any 0.15.0
 * change. The shared settings (Decision 127) and the relaxed `required`
 * (Decisions 124, 129) must leave it byte for byte the same. Never
 * regenerate it.
 *
 * @module
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { catalogToolDefinition } from '../../catalog/catalogTool.js';
import {
  toolFixtureAliases,
  toolFixtureCatalog,
} from './toolFixtureCatalog.js';

const baseline = readFileSync(
  fileURLToPath(new URL('toolDefinitions-0.14.0.json', import.meta.url)),
  'utf8',
).replace(/\r\n/g, '\n');

describe('0.14.0 tool definition baseline', () => {
  it('builds the definitions 0.14.0 built, byte for byte', () => {
    const definitions = toolFixtureCatalog.entries.map((entry) =>
      catalogToolDefinition(entry, {
        prefix: 'fixture',
        ...(toolFixtureAliases[entry.name]
          ? { inputAliases: toolFixtureAliases[entry.name] }
          : {}),
      }),
    );
    expect(`${JSON.stringify(definitions, null, 2)}\n`).toBe(baseline);
  });
});
