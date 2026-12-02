/**
 * How the service CLI's `status`, `config` and `config apply` reach the
 * running service at `http://127.0.0.1:<port>`: bare `fetchJson`/`postJson`
 * as in 0.12.0, or, given a catalog, its client with the standard entries,
 * carrying an API key where each entry's auth declares one (spec 5.11).
 *
 * @module
 */

import { Option } from '@commander-js/extra-typings';

import type { ClientAuth } from '../../catalog/clientAuth.js';
import { CatalogClientError } from '../../catalog/clientError.js';
import { createCatalogClient } from '../../catalog/createCatalogClient.js';
import type { Catalog, CatalogEntry } from '../../catalog/types.js';
import { fetchJson, postJson } from '../../plugin/http.js';
import { getErrorMessage } from '../../utils.js';
import { redactSecrets } from '../jeeves/plugins/secrets.js';

/** The standard entries the commands call. */
const ENTRIES = ['status', 'config', 'configApply'] as const;

/** A standard entry name. */
export type ServiceApiEntry = (typeof ENTRIES)[number];

/** One command's request: its entry and the entry's input. */
export type ServiceApiRequest =
  | { entry: 'status' }
  | { entry: 'config'; path?: string }
  | { entry: 'configApply'; patch: Record<string, unknown>; replace?: true };

/** What the commands need: whether they take a key, and how to call. */
export interface ServiceApi {
  /** The env variable the key falls back to; set only when a key is taken. */
  keyEnv?: string;
  /**
   * Call the service.
   *
   * @param port - Service port.
   * @param request - Entry and input.
   * @param key - API key (`--api-key`, else the env variable).
   * @returns The response body.
   */
  call: (
    port: string,
    request: ServiceApiRequest,
    key?: string,
  ) => Promise<unknown>;
  /**
   * A failure's text, with the key removed.
   *
   * @param err - The thrown error.
   * @param key - The key in use, if any.
   */
  failure: (err: unknown, key?: string) => string;
}

/**
 * Where an entry takes a CLI key: its first bearer, header or query scheme
 * (a CLI key is never sent as a cookie).
 *
 * @param entry - The entry.
 * @param key - The key.
 * @returns The client credential, or `undefined` when none applies.
 */
export function keyAuth(
  entry: CatalogEntry,
  key: string,
): ClientAuth | undefined {
  if (entry.auth === 'none') return undefined;
  for (const scheme of entry.auth.schemes) {
    if (scheme.in === 'bearer') return { bearer: key };
    if (scheme.in === 'header')
      return { header: { name: scheme.name, value: key } };
    if (scheme.in === 'query')
      return { query: { name: scheme.name, value: key } };
  }
  return undefined;
}

/**
 * The key's env variable: `JEEVES_<NAME>_API_KEY`, the component name
 * upper-cased with each run of other characters as `_`.
 *
 * @param name - Component name.
 * @returns The variable name.
 */
export const apiKeyEnv = (name: string): string =>
  `JEEVES_${name.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_API_KEY`;

/** Today's requests: bare JSON over HTTP. */
function bareCall(port: string, request: ServiceApiRequest): Promise<unknown> {
  const url = `http://127.0.0.1:${port}`;
  if (request.entry === 'status') return fetchJson(`${url}/status`);
  if (request.entry === 'config') {
    const qs = request.path ? `?path=${encodeURIComponent(request.path)}` : '';
    return fetchJson(`${url}/config${qs}`);
  }
  const body: Record<string, unknown> = { patch: request.patch };
  if (request.replace) body.replace = true;
  return postJson(`${url}/config/apply`, body);
}

/**
 * A failure's text: `HTTP <status> <code>: <message>` for a refused call,
 * the message and its cause for no response, any other error's message.
 */
function failureText(err: unknown): string {
  if (!(err instanceof CatalogClientError)) return getErrorMessage(err);
  if (err.status === 0)
    return err.cause === undefined
      ? err.message
      : `${err.message}: ${getErrorMessage(err.cause)}`;
  const code = err.code ? ` ${err.code}` : '';
  return `HTTP ${String(err.status)}${code}: ${err.message}`;
}

/**
 * Every form the key can take in a message: as sent in a header, and
 * URL-encoded as the client sends it in a query (`encodeURIComponent`) or
 * as a server may echo a form-encoded URL (`URLSearchParams`, space as
 * `+`). `redactSecrets` adds each one's JSON-escaped form.
 *
 * @param key - The key.
 * @returns Its distinct forms.
 */
function keyForms(key: string): string[] {
  const form = new URLSearchParams({ k: key }).toString().slice(2);
  return [...new Set([key, encodeURIComponent(key), form])];
}

/**
 * Build the commands' service access.
 *
 * @param name - Component name (for the key's env variable).
 * @param catalog - The component's catalog; without it, bare requests.
 * @returns The service access.
 * @throws Error when the catalog lacks a standard entry.
 */
export function serviceApi(name: string, catalog?: Catalog): ServiceApi {
  const failure = (err: unknown, key?: string): string =>
    redactSecrets(failureText(err), key ? keyForms(key) : []);
  if (!catalog) return { call: bareCall, failure };

  const entries = new Map(catalog.entries.map((e) => [e.name, e]));
  const standard = ENTRIES.map((entryName) => {
    const entry = entries.get(entryName);
    if (!entry)
      throw new Error(
        `createServiceCli: the catalog has no "${entryName}" entry (use standardEntries)`,
      );
    return entry;
  });
  const takesKey = standard.some((e) => keyAuth(e, 'k') !== undefined);

  const call = (
    port: string,
    request: ServiceApiRequest,
    key?: string,
  ): Promise<unknown> => {
    const { entry: entryName, ...input } = request;
    const auth = key
      ? keyAuth(entries.get(entryName) as CatalogEntry, key)
      : undefined;
    const client = createCatalogClient(catalog, {
      baseUrl: `http://127.0.0.1:${port}`,
      ...(auth ? { auth } : {}),
    }) as unknown as Record<
      ServiceApiEntry,
      (input: unknown) => Promise<unknown>
    >;
    return client[entryName](input);
  };
  return { ...(takesKey ? { keyEnv: apiKeyEnv(name) } : {}), call, failure };
}

/**
 * Add `--api-key <key>` to a command when the service takes a key.
 *
 * @param command - A command that calls the service.
 * @param api - The service access.
 */
export function addKeyOption(
  command: { addOption: (option: Option) => unknown },
  api: ServiceApi,
): void {
  if (api.keyEnv)
    command.addOption(
      new Option('--api-key <key>', `API key (default: $${api.keyEnv})`),
    );
}

/**
 * The key a call sends: `--api-key`, else the env variable; none when the
 * service takes no key.
 *
 * @param command - The running command.
 * @param api - The service access.
 * @returns The key, if any.
 */
export function keyFor(
  command: { opts: () => object },
  api: ServiceApi,
): string | undefined {
  const { apiKey } = command.opts() as { apiKey?: string };
  const fromEnv = api.keyEnv && process.env[api.keyEnv];
  return apiKey || fromEnv || undefined;
}
