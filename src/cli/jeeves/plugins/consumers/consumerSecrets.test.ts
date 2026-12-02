/**
 * Tests for `decideConsumerSecret`: one row per rule (explicit value, slice
 * literal, plugin value, generated; `${VAR}` and non-string slice values;
 * no parent file; an unreadable parent file), the failures, and that no
 * message or warning ever contains a secret.
 */

import { describe, expect, it, vi } from 'vitest';

import { ConsumerConfigError } from './consumerError.js';
import {
  decideConsumerSecret,
  type SecretDecision,
  type SecretInput,
} from './consumerSecrets.js';
import type { ParentSlice } from './parentConfig.js';

const PATH = '/cfg/jeeves-server/config.json';
const EXPLICIT = 'explicit-seed-1';
const PLUGIN = 'plugin-seed-2';
const SLICE = 'slice-seed-3';
const GENERATED = 'generated-seed-4';
const SECRET_VALUES = [EXPLICIT, PLUGIN, SLICE, GENERATED];

const okSlice = (slice?: Record<string, unknown>): ParentSlice =>
  slice ? { kind: 'ok', slice } : { kind: 'ok' };
const NO_FILE: ParentSlice = { kind: 'noFile' };
const UNREADABLE: ParentSlice = {
  kind: 'unreadable',
  reason: 'is not valid JSON',
};

interface Row {
  name: string;
  parent: ParentSlice;
  explicit?: string;
  plugin?: string;
  expected: Omit<SecretDecision, 'warning'>;
  warning?: string;
}

/** The input for a row, with a generator spy. */
function inputOf(
  parent: ParentSlice,
  explicit?: string,
  plugin?: string,
): SecretInput & { generate: ReturnType<typeof vi.fn<() => string>> } {
  return {
    consumerId: 'jeeves-alpha-openclaw',
    field: 'key',
    pluginField: 'pluginKey',
    parentName: 'server',
    path: PATH,
    parent,
    ...(explicit !== undefined ? { explicit } : {}),
    ...(plugin !== undefined ? { plugin } : {}),
    generate: vi.fn(() => GENERATED),
  };
}

const rows: Row[] = [
  {
    name: 'an explicit value is written to both ends',
    parent: okSlice({}),
    explicit: EXPLICIT,
    plugin: PLUGIN,
    expected: {
      value: EXPLICIT,
      source: 'file',
      writePlugin: true,
      sliceValue: EXPLICIT,
    },
  },
  {
    name: 'an explicit value equal to the slice literal leaves the slice',
    parent: okSlice({ key: EXPLICIT }),
    explicit: EXPLICIT,
    expected: { value: EXPLICIT, source: 'file', writePlugin: true },
  },
  {
    name: 'an explicit value equal to the plugin value is not rewritten there',
    parent: okSlice(),
    explicit: PLUGIN,
    plugin: PLUGIN,
    expected: {
      value: PLUGIN,
      source: 'file',
      writePlugin: false,
      sliceValue: PLUGIN,
    },
  },
  {
    name: 'a slice literal is given to an absent plugin value',
    parent: okSlice({ key: SLICE }),
    expected: { value: SLICE, source: 'parent config', writePlugin: true },
  },
  {
    name: 'a slice literal equal to the plugin value changes nothing',
    parent: okSlice({ key: SLICE }),
    plugin: SLICE,
    expected: { value: SLICE, source: 'existing', writePlugin: false },
  },
  {
    name: 'the plugin value is copied into an absent slice field',
    parent: okSlice({ other: 1 }),
    plugin: PLUGIN,
    expected: {
      value: PLUGIN,
      source: 'existing',
      writePlugin: false,
      sliceValue: PLUGIN,
    },
  },
  {
    name: 'an empty-string slice value counts as absent',
    parent: okSlice({ key: '' }),
    plugin: PLUGIN,
    expected: {
      value: PLUGIN,
      source: 'existing',
      writePlugin: false,
      sliceValue: PLUGIN,
    },
  },
  {
    name: 'a seed is generated when neither end has one',
    parent: okSlice(),
    expected: {
      value: GENERATED,
      source: 'generated',
      writePlugin: true,
      sliceValue: GENERATED,
    },
  },
  {
    name: 'a ${VAR} slice value is kept, and so is the plugin value',
    parent: okSlice({ key: '${ALPHA_KEY}' }),
    plugin: PLUGIN,
    expected: { value: PLUGIN, source: 'existing', writePlugin: false },
    warning: 'is not a literal seed',
  },
  {
    name: 'a non-string slice value is kept, and so is the plugin value',
    parent: okSlice({ key: 42 }),
    plugin: PLUGIN,
    expected: { value: PLUGIN, source: 'existing', writePlugin: false },
    warning: 'is not a literal seed',
  },
  {
    name: 'a ${VAR} slice value is kept; an explicit value goes to the plugin',
    parent: okSlice({ key: '${ALPHA_KEY}' }),
    explicit: EXPLICIT,
    expected: { value: EXPLICIT, source: 'file', writePlugin: true },
    warning: 'left unchanged',
  },
  {
    name: 'no parent file: the plugin value is kept',
    parent: NO_FILE,
    plugin: PLUGIN,
    expected: { value: PLUGIN, source: 'existing', writePlugin: false },
    warning: 'then restart jeeves-server',
  },
  {
    name: 'no parent file: an explicit value goes to the plugin only',
    parent: NO_FILE,
    explicit: EXPLICIT,
    expected: { value: EXPLICIT, source: 'file', writePlugin: true },
    warning: `${PATH} not found`,
  },
  {
    name: 'an unreadable parent file: the plugin value is kept',
    parent: UNREADABLE,
    plugin: PLUGIN,
    expected: { value: PLUGIN, source: 'existing', writePlugin: false },
    warning: `${PATH} is not valid JSON; consumers.jeeves-alpha-openclaw.key in ${PATH} was not checked.`,
  },
];

const failures: [
  string,
  ParentSlice,
  string | undefined,
  string | undefined,
  string,
][] = [
  [
    'a slice literal that differs from the plugin value',
    okSlice({ key: SLICE }),
    undefined,
    PLUGIN,
    'differs from',
  ],
  [
    'a ${VAR} slice value and nothing else',
    okSlice({ key: '${ALPHA_KEY}' }),
    undefined,
    undefined,
    "can't be derived",
  ],
  [
    'no parent file and nothing else',
    NO_FILE,
    undefined,
    undefined,
    'not found',
  ],
  [
    'an unreadable parent file and an explicit value',
    UNREADABLE,
    EXPLICIT,
    undefined,
    "can't be read or set",
  ],
  [
    'an unreadable parent file, an explicit value and a plugin value',
    UNREADABLE,
    EXPLICIT,
    PLUGIN,
    "can't be read or set",
  ],
  [
    'an unreadable parent file and nothing else',
    UNREADABLE,
    undefined,
    undefined,
    "can't be read or set",
  ],
];

/** Assert a text holds no secret value. */
function expectNoSecret(text: string): void {
  for (const secret of SECRET_VALUES) expect(text).not.toContain(secret);
}

describe('decideConsumerSecret', () => {
  it.each(rows)('$name', ({ parent, explicit, plugin, expected, warning }) => {
    const input = inputOf(parent, explicit, plugin);
    const { warning: actual, ...decision } = decideConsumerSecret(input);
    expect(decision).toEqual(expected);
    expect(actual === undefined).toBe(warning === undefined);
    expect(actual ?? '').toContain(warning ?? '');
    expectNoSecret(actual ?? '');
    expect(input.generate).toHaveBeenCalledTimes(
      expected.source === 'generated' ? 1 : 0,
    );
  });

  it.each(failures)(
    'fails for %s, naming no secret',
    (_name, parent, explicit, plugin, message) => {
      const input = inputOf(parent, explicit, plugin);
      let error: unknown;
      try {
        decideConsumerSecret(input);
      } catch (caught) {
        error = caught;
      }
      expect(error).toBeInstanceOf(ConsumerConfigError);
      expect(String(error)).toContain(message);
      expectNoSecret(String(error));
      expect(input.generate).not.toHaveBeenCalled();
    },
  );
});
