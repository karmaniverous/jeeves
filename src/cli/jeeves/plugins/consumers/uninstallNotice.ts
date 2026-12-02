/**
 * The notice `jeeves uninstall` prints for each consumer slice it leaves in
 * place (spec 5.8: uninstall never removes a slice). Read-only.
 *
 * @remarks
 * Looks at every `<configRoot>/jeeves-<name>/config.json` and names each
 * `consumers.<pluginId>` it holds for a plugin being uninstalled. A file
 * that can't be read or parsed is skipped.
 *
 * @module
 */

import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { isRecord } from '../../../../utils.js';
import { nodeReadTextFile, type ReadTextFile } from './parentConfig.js';

/** Lists directory entry names; empty when the directory can't be read. */
export type ListDir = (path: string) => string[];

const nodeListDir: ListDir = (path) => {
  try {
    return readdirSync(path);
  } catch {
    return [];
  }
};

/**
 * Notices for the consumer slices left behind by an uninstall.
 *
 * @param configRoot - Platform config root.
 * @param pluginIds - Plugins being uninstalled.
 * @param ports - Directory listing and file reading (default: `node:fs`).
 * @returns One line per slice found, naming the file and the slice.
 */
export function consumerSliceNotices(
  configRoot: string,
  pluginIds: readonly string[],
  ports: { listDir: ListDir; readText: ReadTextFile } = {
    listDir: nodeListDir,
    readText: nodeReadTextFile,
  },
): string[] {
  const notices: string[] = [];
  for (const name of ports.listDir(configRoot).sort()) {
    if (!name.startsWith('jeeves-')) continue;
    const path = join(configRoot, name, 'config.json');
    const text = ports.readText(path);
    if (text === undefined) continue;
    let consumers: unknown;
    try {
      const raw: unknown = JSON.parse(text);
      consumers = isRecord(raw) ? raw['consumers'] : undefined;
    } catch {
      continue;
    }
    if (!isRecord(consumers)) continue;
    for (const id of pluginIds) {
      if (consumers[id] !== undefined) {
        notices.push(
          `consumers.${id} in ${path} was left in place; remove it there if it is no longer needed.`,
        );
      }
    }
  }
  return notices;
}
