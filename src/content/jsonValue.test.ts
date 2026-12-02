import { describe, expect, it } from 'vitest';

import { isJsonValue } from './jsonValue.js';

describe('isJsonValue', () => {
  it.each<[string, unknown]>([
    ['a string', 'x'],
    ['an empty string', ''],
    ['zero', 0],
    ['a negative float', -1.5],
    ['true', true],
    ['false', false],
    ['null', null],
    ['an empty array', []],
    ['a nested array', [1, ['a', null], { b: [true] }]],
    ['an empty object', {}],
    ['a null-prototype object', Object.assign(Object.create(null), { a: 1 })],
    ['a nested object', { a: { b: [1, 'c'] } }],
  ])('accepts %s', (_label, value) => {
    expect(isJsonValue(value)).toBe(true);
  });

  it.each<[string, unknown]>([
    ['undefined', undefined],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['a bigint', 1n],
    ['a symbol', Symbol('s')],
    ['a function', () => 1],
    ['a Date', new Date(0)],
    ['a Map', new Map()],
    [
      'a class instance',
      new (class Thing {
        readonly value = 1;
      })(),
    ],
    ['undefined inside an array', [1, undefined]],
    ['NaN inside an object', { a: { b: Number.NaN } }],
    ['a Date inside an object', { when: new Date(0) }],
  ])('rejects %s', (_label, value) => {
    expect(isJsonValue(value)).toBe(false);
  });
});
