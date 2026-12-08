/**
 * MCP tool definitions built and checked once (spec 0.12.0 §5.2, Decisions
 * 94, 97), from the shared settings and definition in `/catalog` (Decision
 * 127).
 *
 * @module
 */

import { fromJsonSchema } from '@modelcontextprotocol/server';

import {
  type CatalogToolAnnotations,
  catalogToolDefinition,
} from '../catalog/catalogTool.js';
import { formatIssues } from '../catalog/formatIssues.js';
import { catalogToolSettingsSchema } from '../catalog/toolSettings.js';
import type { CatalogEntry } from '../catalog/types.js';
import { DEFAULT_FETCH_TIMEOUT_MS } from '../plugin/http.js';
import type { CatalogMcpContent, McpToolSettings } from './catalogMcpServer.js';

/** A tool definition built once, at preparation. */
export interface PreparedTool {
  entry: CatalogEntry;
  settings: McpToolSettings;
  name: string;
  description: string;
  inputSchema: ReturnType<typeof fromJsonSchema<Record<string, unknown>>>;
  annotations: CatalogToolAnnotations;
  timeoutMs: number;
}

/**
 * Build and check every selected tool's definition.
 *
 * @param content - What the server serves.
 * @returns The prepared tools, in catalog order.
 * @throws Error for an unknown entry, settings the shared schema refuses
 *   (`catalogToolSettingsSchema`), a duplicate tool name, an invalid or
 *   colliding alias, an entry with a binary request body, a `defaults` or
 *   `fixed` key that names no parameter, or a parameter in both.
 */
export function prepareTools(content: CatalogMcpContent): PreparedTool[] {
  const selection = content.tools;
  const known = new Set(content.catalog.entries.map((e) => e.name));
  for (const name of Object.keys(selection))
    if (!known.has(name))
      throw new Error(`MCP tools: unknown catalog entry "${name}"`);

  const tools: PreparedTool[] = [];
  const names = new Set<string>();
  for (const entry of content.catalog.entries) {
    const selected = selection[entry.name];
    if (selected === undefined) continue;
    const parsed = catalogToolSettingsSchema.safeParse(
      selected === true ? {} : selected,
    );
    if (!parsed.success)
      throw new Error(
        `MCP tool for entry "${entry.name}": invalid settings: ${formatIssues(parsed.error.issues)}`,
      );
    const settings = parsed.data;
    const { inputAliases, defaults, fixed } = settings;
    const definition = catalogToolDefinition(entry, {
      prefix: content.prefix,
      ...(inputAliases ? { inputAliases } : {}),
      ...(defaults ? { defaults } : {}),
      ...(fixed ? { fixed } : {}),
    });
    if (names.has(definition.name))
      throw new Error(`MCP tools: duplicate tool name "${definition.name}"`);
    names.add(definition.name);
    tools.push({
      entry,
      settings,
      name: definition.name,
      description: definition.description,
      inputSchema: fromJsonSchema<Record<string, unknown>>(
        definition.inputSchema,
      ),
      annotations: definition.annotations,
      timeoutMs:
        settings.timeoutMs ?? content.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS,
    });
  }
  return tools;
}
