import { describe, expect, it } from 'vitest';

import {
  applyToolPresets,
  catalogToolSettingsSchema,
  checkToolPresets,
} from './toolSettings.js';

describe('catalogToolSettingsSchema', () => {
  it('accepts every setting', () => {
    const settings = {
      inputAliases: { id: 'jobId' },
      defaults: { limit: 10 },
      fixed: { raw: true },
      timeoutMs: 1_800_000,
    };
    expect(catalogToolSettingsSchema.parse(settings)).toEqual(settings);
  });

  it.each([0, -1, 1.5, '100'])('refuses timeoutMs %j', (timeoutMs) => {
    expect(catalogToolSettingsSchema.safeParse({ timeoutMs }).success).toBe(
      false,
    );
  });
});

describe('checkToolPresets', () => {
  const parameters = ['path', 'raw', 'limit'];

  it('accepts presets that name parameters', () => {
    expect(() => {
      checkToolPresets('e', parameters, {
        defaults: { limit: 1 },
        fixed: { raw: '1' },
      });
    }).not.toThrow();
  });

  it.each([
    [
      { fixed: { nope: 1 } },
      'Tool for entry "e": fixed parameter "nope" is not a parameter',
    ],
    [
      { defaults: { nope: 1 } },
      'Tool for entry "e": defaults parameter "nope" is not a parameter',
    ],
    [
      { defaults: { raw: '0' }, fixed: { raw: '1' } },
      'Tool for entry "e": "raw" is in both defaults and fixed',
    ],
  ])('throws for %j', (presets, message) => {
    expect(() => {
      checkToolPresets('e', parameters, presets);
    }).toThrow(message);
  });
});

describe('applyToolPresets', () => {
  it('puts defaults under the caller and fixed over it', () => {
    expect(
      applyToolPresets(
        { a: 'caller', c: 'caller' },
        { defaults: { a: 'default', b: 'default' }, fixed: { c: 'fixed' } },
      ),
    ).toEqual({ a: 'caller', b: 'default', c: 'fixed' });
  });

  it('treats an undefined caller value as omitted', () => {
    expect(
      applyToolPresets({ a: undefined }, { defaults: { a: 'default' } }),
    ).toEqual({ a: 'default' });
  });

  it('returns the parameters unchanged without presets', () => {
    expect(applyToolPresets({ a: 1 }, {})).toEqual({ a: 1 });
  });
});
