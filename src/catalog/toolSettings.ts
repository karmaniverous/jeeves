/**
 * Settings of one catalog tool, shared by plugin tools and `/mcp`
 * (Decision 127): their schema, the preset checks and the preset merge.
 * Pure; no I/O.
 *
 * @module
 */

import { z } from 'zod';

/**
 * How one catalog entry is exposed as a tool, on either surface: plugin
 * tools add `description` and `catalogMode`; `/mcp` uses it as is.
 */
export const catalogToolSettingsSchema = z.object({
  /**
   * Tool parameter names for entry fields, keyed by entry field: e.g.
   * `{ patch: 'config' }` exposes `patch` as `config`.
   */
  inputAliases: z.record(z.string(), z.string()).optional(),
  /**
   * Parameters sent when the caller omits them, keyed by tool parameter
   * name. They stay in the published schema, no longer required, and the
   * caller may override them.
   */
  defaults: z.record(z.string(), z.unknown()).optional(),
  /**
   * Parameters always sent with these values, keyed by tool parameter name.
   * They are removed from the published schema, so the caller can neither
   * see nor override them.
   */
  fixed: z.record(z.string(), z.unknown()).optional(),
  /** Abort a call after this many milliseconds. */
  timeoutMs: z.number().int().positive().optional(),
});

/** Settings of one catalog tool (see {@link catalogToolSettingsSchema}). */
export type CatalogToolSettings = z.infer<typeof catalogToolSettingsSchema>;

/** The preset part of {@link CatalogToolSettings}. */
export type CatalogToolPresets = Pick<
  CatalogToolSettings,
  'defaults' | 'fixed'
>;

/**
 * Check a tool's presets against its parameters.
 *
 * @param entryName - The tool's entry, for the message.
 * @param parameters - The tool's parameter names (after aliasing).
 * @param presets - Its `defaults` and `fixed`.
 * @throws Error for a `defaults` or `fixed` key that names no parameter, or
 *   a parameter in both.
 */
export function checkToolPresets(
  entryName: string,
  parameters: readonly string[],
  presets: CatalogToolPresets,
): void {
  const at = `Tool for entry "${entryName}"`;
  for (const kind of ['fixed', 'defaults'] as const)
    for (const name of Object.keys(presets[kind] ?? {}))
      if (!parameters.includes(name))
        throw new Error(
          `${at}: ${kind} parameter "${name}" is not a parameter`,
        );
  for (const name of Object.keys(presets.fixed ?? {}))
    if (presets.defaults && name in presets.defaults)
      throw new Error(`${at}: "${name}" is in both defaults and fixed`);
}

/**
 * A call's parameters with the tool's presets applied: `defaults` under the
 * caller's values, `fixed` over them. A caller value of `undefined` counts
 * as omitted.
 *
 * @param params - The caller's parameters.
 * @param presets - The tool's `defaults` and `fixed`.
 * @returns The parameters to build the request from.
 */
export function applyToolPresets(
  params: Readonly<Record<string, unknown>>,
  presets: CatalogToolPresets,
): Record<string, unknown> {
  const given = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined),
  );
  return { ...presets.defaults, ...given, ...presets.fixed };
}
