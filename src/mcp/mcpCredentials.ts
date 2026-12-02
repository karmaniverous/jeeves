/**
 * Which caller headers `/mcp` forwards to each tool call: the credential
 * headers the selected tools' entries declare, or a checked subset given as
 * `credentialHeaders` (spec 5.10, Decisions 96, 105). Pure.
 *
 * @module
 */

import type { Catalog } from '../catalog/types.js';

/**
 * Request headers that carry a credential under the catalog's auth schemes:
 * `authorization` for bearer and the named header. A query credential is not
 * forwarded (it names the endpoint URL, not a tool call's), and a cookie
 * never is, even when the catalog declares a cookie scheme (or a header
 * scheme named `Cookie`): MCP clients are not browsers, and a session cookie
 * must not run tools as its owner (Decision 96).
 *
 * @param catalog - The endpoint catalog (or any set of its entries).
 * @returns Lowercase header names, sorted.
 */
export function credentialHeaderNames(catalog: Catalog): string[] {
  const names = new Set<string>();
  for (const { auth } of catalog.entries) {
    if (auth === 'none') continue;
    for (const scheme of auth.schemes) {
      if (scheme.in === 'bearer') names.add('authorization');
      else if (scheme.in === 'header' && scheme.name.toLowerCase() !== 'cookie')
        names.add(scheme.name.toLowerCase());
    }
  }
  return [...names].sort();
}

/**
 * The headers `/mcp` forwards: the selected tools' credential headers, or
 * `override` checked against them.
 *
 * @param catalog - The endpoint catalog.
 * @param tools - The tool selection (entry names; `undefined` values are
 *   not selected).
 * @param override - `credentialHeaders`: lower-case names, each one the
 *   selected tools declare; `[]` forwards nothing.
 * @returns Lowercase header names, sorted.
 * @throws Error for `cookie` or a name the selected tools don't declare.
 */
export function endpointCredentialHeaders(
  catalog: Catalog,
  tools: Readonly<Record<string, unknown>>,
  override?: readonly string[],
): string[] {
  const declared = credentialHeaderNames({
    ...catalog,
    entries: catalog.entries.filter((e) => tools[e.name] !== undefined),
  });
  if (override === undefined) return declared;
  for (const name of override) {
    if (name.toLowerCase() === 'cookie')
      throw new Error('MCP credentialHeaders: a cookie is never forwarded');
    if (!declared.includes(name))
      throw new Error(
        `MCP credentialHeaders: "${name}" is not a credential header of the selected tools (${declared.join(', ') || 'none'}); names are lower-case`,
      );
  }
  return [...new Set(override)].sort();
}
