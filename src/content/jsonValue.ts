/**
 * `JsonValue`: a value that survives `JSON.stringify` and `JSON.parse`
 * unchanged, with a pure runtime check. Browser-safe.
 *
 * @module
 */

/**
 * A JSON value: string, finite number, boolean, `null`, array of JSON
 * values, or plain object of JSON values.
 */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

/**
 * Whether a value is a plain object (prototype `Object.prototype` or
 * `null`).
 *
 * @param value - Any value.
 * @returns True for `{}` and `Object.create(null)`; false for arrays, class
 *   instances, dates and the like.
 */
const isPlainObject = (value: object): boolean => {
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

/**
 * Whether a value is a {@link JsonValue}, checked deeply.
 *
 * @param value - Any value.
 * @returns True when the value round-trips through JSON unchanged.
 */
export function isJsonValue(value: unknown): value is JsonValue {
  if (value === null) return true;
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return true;
    case 'number':
      return Number.isFinite(value);
    case 'object':
      if (Array.isArray(value)) return value.every(isJsonValue);
      return (
        isPlainObject(value) &&
        Object.values(value as Record<string, unknown>).every(isJsonValue)
      );
    default:
      return false;
  }
}
