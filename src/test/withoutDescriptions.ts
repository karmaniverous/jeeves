/**
 * Compare a generated JSON document with a recording by structure, not
 * wording. Test-only helper.
 *
 * @module
 */

/**
 * A JSON text without its descriptions, so rewording one is no difference.
 * Everything else, key order included, stays.
 *
 * @param json - The JSON text.
 * @returns The same document, 2-space, without string `description` values
 *   (a property that is itself named `description` stays).
 */
export function withoutDescriptions(json: string): string {
  return JSON.stringify(
    JSON.parse(json),
    (key, value: unknown) =>
      key === 'description' && typeof value === 'string' ? undefined : value,
    2,
  );
}
