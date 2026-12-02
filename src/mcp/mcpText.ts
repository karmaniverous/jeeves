/**
 * Dynamic `/mcp` text (spec 5.5): `instructions` and `skill.text` given as
 * functions are resolved per request: instructions only for a request whose
 * response carries them (`initialize`, `server/discover`), the skill on each
 * read. A function that throws is logged and the request served without it.
 *
 * @module
 */

import { ResourceNotFoundError } from '@modelcontextprotocol/server';

import type { McpSkill } from './catalogMcpServer.js';
import type { ServedText } from './catalogMcpServer.js';

/**
 * Text `/mcp` serves: a string, or a function called when the text is
 * needed, such as one returning `composeContent` of a recipe in the
 * `runtime` context.
 *
 * @example
 * ```ts
 * const instructions: McpText = () =>
 *   composeContent(recipe, { context: 'runtime', from: import.meta.url });
 * ```
 */
export type McpText = string | (() => string | Promise<string>);

/**
 * The skill `/mcp` serves as a resource; `text` may be a function, called
 * on each read.
 */
export interface McpEndpointSkill extends Omit<McpSkill, 'text'> {
  /** Markdown content, or a function returning it. */
  text: McpText;
}

/** Where a failing text function is reported. */
export interface McpTextLogger {
  /** Log an error with its context. */
  error: (context: { err: unknown }, message: string) => void;
}

/** JSON-RPC methods whose result carries the server `instructions`. */
const INSTRUCTIONS_METHODS = new Set(['initialize', 'server/discover']);

/**
 * Whether a parsed `/mcp` body asks for something that carries the
 * instructions (one message, or any message of a batch).
 *
 * @param body - The parsed JSON body.
 * @returns True for `initialize` or `server/discover`.
 */
export function wantsInstructions(body: unknown): boolean {
  const messages: unknown[] = Array.isArray(body) ? body : [body];
  return messages.some(
    (m) =>
      typeof m === 'object' &&
      m !== null &&
      INSTRUCTIONS_METHODS.has(String((m as { method?: unknown }).method)),
  );
}

/**
 * The text to serve for one request.
 *
 * @param body - The parsed request body.
 * @param instructions - The endpoint's `instructions` option.
 * @param skill - The endpoint's `skill` option.
 * @param log - Where a failing function is logged.
 * @returns Instructions (resolved only when the request needs them) and the
 *   skill with a reader that resolves its text per read.
 */
export async function servedTextFor(
  body: unknown,
  instructions: McpText | undefined,
  skill: McpEndpointSkill | undefined,
  log: McpTextLogger,
): Promise<ServedText> {
  const text: ServedText = {};
  if (typeof instructions === 'string') {
    if (instructions) text.instructions = instructions;
  } else if (instructions && wantsInstructions(body)) {
    try {
      const resolved = await instructions();
      if (resolved) text.instructions = resolved;
    } catch (err) {
      log.error({ err }, 'MCP instructions failed; served without them');
    }
  }
  if (skill) {
    const { uri, name, text: source } = skill;
    text.skill = {
      uri,
      name,
      read:
        typeof source === 'string'
          ? () => source
          : async () => {
              try {
                return await source();
              } catch (err) {
                log.error({ err }, 'MCP skill text failed; served without it');
                throw new ResourceNotFoundError(uri);
              }
            },
    };
  }
  return text;
}
