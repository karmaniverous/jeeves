/**
 * The service CLI key settings: the default variable name, defaults filled
 * in, precedence (flag, variable, `resolve`) and the 401/403 hint
 * (spec 5.11, 5.16 Q25c).
 */
import { Option } from '@commander-js/extra-typings';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CatalogClientError } from '../../catalog/clientError.js';
import { apiKeyEnv, hintFor, resolveKey, serviceKey } from './serviceKey.js';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('apiKeyEnv', () => {
  it.each([
    ['watcher', 'JEEVES_WATCHER_API_KEY'],
    ['server', 'JEEVES_SERVER_API_KEY'],
    ['my-thing.v2', 'JEEVES_MY_THING_V2_API_KEY'],
    ['my--thing', 'JEEVES_MY_THING_API_KEY'],
  ])('%s -> %s', (name, env) => {
    expect(apiKeyEnv(name)).toBe(env);
  });
});

describe('serviceKey', () => {
  it('defaults to --api-key and JEEVES_<NAME>_API_KEY', () => {
    expect(serviceKey('server')).toEqual({
      flags: '--api-key <key>',
      attribute: 'apiKey',
      envVar: 'JEEVES_SERVER_API_KEY',
      options: [],
    });
  });

  it('takes each field as given', () => {
    const option = new Option('-c, --config <path>');
    const resolve = () => undefined;
    const hint = () => 'hint';
    expect(
      serviceKey('server', {
        flags: '-k, --key <key>',
        envVar: 'JEEVES_SERVER_KEY',
        options: [option],
        resolve,
        hint,
      }),
    ).toEqual({
      flags: '-k, --key <key>',
      attribute: 'key',
      envVar: 'JEEVES_SERVER_KEY',
      options: [option],
      resolve,
      hint,
    });
  });
});

describe('resolveKey', () => {
  const resolve = vi.fn(() => 'from-resolve');
  const key = serviceKey('server', { envVar: 'TEST_KEY', resolve });

  afterEach(() => {
    resolve.mockClear();
  });

  it('takes the flag first, without calling resolve', async () => {
    vi.stubEnv('TEST_KEY', 'from-env');
    expect(await resolveKey({ apiKey: 'from-flag' }, key)).toBe('from-flag');
    expect(resolve).not.toHaveBeenCalled();
  });

  it('then the variable, without calling resolve', async () => {
    vi.stubEnv('TEST_KEY', 'from-env');
    expect(await resolveKey({ apiKey: '' }, key)).toBe('from-env');
    expect(resolve).not.toHaveBeenCalled();
  });

  it('then resolve, given the command options', async () => {
    vi.stubEnv('TEST_KEY', '');
    const opts = { config: 'x.json' };
    expect(await resolveKey(opts, key)).toBe('from-resolve');
    expect(resolve).toHaveBeenCalledWith(opts);
  });

  it.each([
    ['undefined', undefined],
    ['empty', ''],
  ])('gives no key when resolve returns %s (async too)', async (_, value) => {
    vi.stubEnv('TEST_KEY', '');
    const async = serviceKey('s', {
      envVar: 'TEST_KEY',
      resolve: () => Promise.resolve(value),
    });
    expect(await resolveKey({}, async)).toBeUndefined();
  });

  it.each([
    ['flag', { apiKey: '  ' }, 'from-env'],
    ['variable', {}, 'from-resolve'],
  ])('treats a blank %s as no key', async (source, opts, expected) => {
    vi.stubEnv('TEST_KEY', source === 'variable' ? ' \t' : 'from-env');
    expect(await resolveKey(opts, key)).toBe(expected);
  });

  it('treats a blank resolve result as no key', async () => {
    vi.stubEnv('TEST_KEY', '');
    const blank = serviceKey('s', { envVar: 'TEST_KEY', resolve: () => ' ' });
    expect(await resolveKey({}, blank)).toBeUndefined();
  });

  it('gives no key without resolve', async () => {
    vi.stubEnv('JEEVES_S_API_KEY', '');
    expect(await resolveKey({}, serviceKey('s'))).toBeUndefined();
  });
});

describe('hintFor', () => {
  const refused = (status: number) =>
    new CatalogClientError(`HTTP ${String(status)}`, { status });
  const key = serviceKey('s', {
    hint: (status, { keySent }) =>
      `hint ${String(status)} ${keySent ? 'refused' : 'missing'}`,
  });

  it.each([
    [401, true, 'hint 401 refused'],
    [401, false, 'hint 401 missing'],
    [403, true, 'hint 403 refused'],
  ] as const)(
    'gives the hint for %i, keySent %s',
    (status, keySent, expected) => {
      expect(hintFor(refused(status), key, keySent)).toBe(expected);
    },
  );

  it.each([
    ['a 404', refused(404)],
    ['a 500', refused(500)],
    ['no response', refused(0)],
    ['another error', new Error('401')],
  ])('gives none for %s', (_, err) => {
    expect(hintFor(err, key, true)).toBeUndefined();
  });

  it('gives none without a hint', () => {
    expect(hintFor(refused(401), serviceKey('s'), true)).toBeUndefined();
  });
});
