/**
 * One service call from `status`, `config` or `config apply`: resolve the
 * key when the command's entry takes one, call, print the JSON result, or
 * print the redacted failure on stderr with exit code 1 (and, when the
 * command takes the key, the component's hint after a 401 or 403).
 *
 * @module
 */

import type { ServiceApi, ServiceApiRequest } from './serviceApi.js';
import { redactKey } from './serviceApi.js';
import { hintFor, resolveKey, type ServiceKey } from './serviceKey.js';

/** What every call shares: how to reach the service and take the key. */
export interface ServiceCallContext {
  api: ServiceApi;
  key: ServiceKey;
}

/**
 * Run one call and report it.
 *
 * @param ctx - Service access and key settings.
 * @param opts - The running command's options.
 * @param port - Service port.
 * @param request - Entry and input.
 * @param failPrefix - What a failure line starts with.
 */
export async function runServiceCall(
  ctx: ServiceCallContext,
  opts: Record<string, unknown>,
  port: string,
  request: ServiceApiRequest,
  failPrefix: string,
): Promise<void> {
  const keyed = ctx.api.takesKey(request.entry);
  let key: string | undefined;
  try {
    if (keyed) key = await resolveKey(opts, ctx.key);
    const result = await ctx.api.call(port, request, key);
    console.log(JSON.stringify(result, null, 2));
  } catch (err: unknown) {
    console.error(`${failPrefix}: ${ctx.api.failure(err, key)}`);
    // Only a command that takes the key hints about it.
    const hint = keyed && hintFor(err, ctx.key, key !== undefined);
    if (hint) console.error(redactKey(hint, key));
    process.exitCode = 1;
  }
}
