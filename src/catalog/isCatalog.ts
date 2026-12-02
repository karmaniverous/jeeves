/**
 * Whether a value looks like a catalog from `defineCatalog` (an object with
 * an `entries` array), for option schemas that accept one. Pure.
 *
 * @module
 */

import type { Catalog } from './types.js';

/**
 * Whether `value` is shaped like a catalog.
 *
 * @param value - Any value.
 * @returns True for an object with an `entries` array.
 */
export const isCatalog = (value: unknown): value is Catalog =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as Catalog).entries);
