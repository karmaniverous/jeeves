/**
 * `createServiceCli`'s option validation (spec 5.16, Q25c): each invalid
 * option, and `apiKey` flags or options clashing with a command's own, throw
 * a `TypeError` naming the field.
 */
import { Option } from '@commander-js/extra-typings';
import { describe, expect, it } from 'vitest';

import { defineCatalog } from '../../catalog/defineCatalog.js';
import { standardEntries } from '../../catalog/standardEntries.js';
import type { AuthSpec } from '../../catalog/types.js';
import { makeTestDescriptor } from '../../test/makeTestDescriptor.js';
import {
  createServiceCli,
  type ServiceCliOptions,
} from './createServiceCli.js';

const BEARER: AuthSpec = { schemes: [{ in: 'bearer' }] };

const catalogWith = (config: AuthSpec) =>
  defineCatalog(standardEntries('watcher', { auth: { config } }));

const program = (options?: ServiceCliOptions) =>
  createServiceCli(makeTestDescriptor(), options);

describe('createServiceCli options', () => {
  it.each([
    ['flags', { flags: '-p, --pass <key>' }],
    ['options', { options: [new Option('-f, --from <path>')] }],
    ['options', { options: [new Option('--replace <x>')] }],
  ] as const)(
    'throws a TypeError for %s clashing with a command option',
    (_, apiKey) => {
      const create = () => program({ catalog: catalogWith(BEARER), apiKey });
      expect(create).toThrow(TypeError);
      expect(create).toThrow(/^createServiceCli: apiKey .*conflicting flag/);
    },
  );

  it.each([
    ['createServiceCli: apiKey needs catalog', { apiKey: {} }],
    [
      'createServiceCli: apiKey.flags must be commander flags',
      { catalog: catalogWith(BEARER), apiKey: { flags: '--key' } },
    ],
    [
      'createServiceCli: apiKey.flags must be commander flags',
      { catalog: catalogWith(BEARER), apiKey: { flags: '--no-key <k>' } },
    ],
    [
      'createServiceCli: apiKey.flags must be commander flags',
      { catalog: catalogWith(BEARER), apiKey: { flags: 'key <k>' } },
    ],
    [
      'createServiceCli: (options) Unrecognized key: "extra"',
      { catalog: catalogWith(BEARER), extra: 1 },
    ],
    [
      'createServiceCli: apiKey.envVar must be an environment variable name',
      { catalog: catalogWith(BEARER), apiKey: { envVar: 'A-B' } },
    ],
    [
      'createServiceCli: apiKey.options.0 must be commander Option objects',
      { catalog: catalogWith(BEARER), apiKey: { options: [{}] } },
    ],
    [
      'createServiceCli: apiKey.resolve must be a function',
      { catalog: catalogWith(BEARER), apiKey: { resolve: 'x' } },
    ],
    [
      'createServiceCli: apiKey.hint must be a function',
      { catalog: catalogWith(BEARER), apiKey: { hint: 1 } },
    ],
    ['createServiceCli: catalog must come from defineCatalog', { catalog: {} }],
  ])('throws a TypeError: %s', (message, options) => {
    expect(() => program(options as ServiceCliOptions)).toThrow(TypeError);
    expect(() => program(options as ServiceCliOptions)).toThrow(message);
  });
});
