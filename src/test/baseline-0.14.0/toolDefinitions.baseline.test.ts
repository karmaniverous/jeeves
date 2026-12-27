/**
 * 0.14.0 baseline for catalog tool definitions (0.15.0 row W1): with no
 * defaulted field and no presets, `catalogToolDefinition` builds what
 * 0.14.0 built, apart from the descriptions' wording.
 *
 * @remarks
 * `toolDefinitions-0.14.0.json` was written by 0.14.0's
 * `catalogToolDefinition` from {@link toolFixtureCatalog}, before any 0.15.0
 * change. The shared settings (Decision 127) and the relaxed `required`
 * (Decisions 124, 129) must leave its structure the same. Never
 * regenerate it.
 *
 * @module
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { catalogToolDefinition } from '../../catalog/catalogTool.js';
import {
  configApplyBodySchema,
  configQuerySchema,
} from '../../catalog/standardEntries.js';
import { withoutDescriptions } from '../withoutDescriptions.js';
import {
  toolFixtureAliases,
  toolFixtureCatalog,
} from './toolFixtureCatalog.js';

const baseline = withoutDescriptions(
  readFileSync(
    fileURLToPath(new URL('toolDefinitions-0.14.0.json', import.meta.url)),
    'utf8',
  ),
);

describe('0.14.0 tool definition baseline', () => {
  it('builds the definitions 0.14.0 built', () => {
    const definitions = toolFixtureCatalog.entries.map((entry) =>
      catalogToolDefinition(entry, {
        prefix: 'fixture',
        ...(toolFixtureAliases[entry.name]
          ? { inputAliases: toolFixtureAliases[entry.name] }
          : {}),
      }),
    );
    expect(withoutDescriptions(JSON.stringify(definitions))).toBe(baseline);
  });

  it('carries the descriptions of the fields, renamed ones too', () => {
    const described = (name: 'config' | 'configApply') => {
      const { inputSchema } = catalogToolDefinition(
        toolFixtureCatalog.byName(name),
        { prefix: 'fixture', inputAliases: toolFixtureAliases[name] },
      );
      const properties = inputSchema.properties as Record<
        string,
        { description?: string }
      >;
      const descriptions = Object.entries(properties).map(
        ([key, p]) => [key, p.description] as const,
      );
      expect(descriptions.filter(([, text]) => !text)).toEqual([]);
      return Object.fromEntries(descriptions);
    };
    const { patch, replace } = configApplyBodySchema.shape;
    expect(described('config')).toEqual({
      path: configQuerySchema.shape.path.unwrap().description,
    });
    expect(described('configApply')).toEqual({
      config: patch.description,
      replace: replace.unwrap().description,
    });
  });
});
