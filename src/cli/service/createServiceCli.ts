/**
 * Factory for the standard Jeeves service CLI.
 *
 * @remarks
 * Produces a Commander program with all standard commands from
 * a component descriptor. Components add domain-specific commands
 * via `descriptor.customCliCommands`. Given the component's catalog,
 * `status`, `config` and `config apply` call the service through its
 * catalog client and take an API key where the entries declare auth.
 *
 * @module
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Command } from '@commander-js/extra-typings';

import type { Catalog } from '../../catalog/types.js';
import type { JeevesComponentDescriptor } from '../../component/descriptor.js';
import { getComponentConfigDir, init } from '../../init.js';
import { getErrorMessage } from '../../utils.js';
import {
  DEFAULT_CONFIG_ROOT,
  DEFAULT_WORKSPACE,
} from '../jeeves/cliDefaults.js';
import { addKeyOption, keyFor, serviceApi } from './serviceApi.js';
import { registerServiceCommands } from './serviceCommands.js';

/** Options of {@link createServiceCli}. */
export interface ServiceCliOptions {
  /**
   * The component's catalog, with the standard entries (`status`, `config`,
   * `configApply`). With it, `status`, `config` and `config apply` call the
   * service through its catalog client; when one of those entries declares
   * auth, they take `--api-key <key>`, falling back to
   * `JEEVES_<NAME>_API_KEY`. Without it, requests are bare JSON over HTTP.
   */
  catalog?: Catalog;
}

/**
 * Create a standard service CLI program from a component descriptor.
 *
 * @remarks
 * Standard commands:
 * - `start -c <path>` - Launch the service process (foreground)
 * - `status [-p port]` - Probe service health
 * - `config [jsonpath] [-p port]` - Query running config (jsonpath optional)
 * - `config validate -c <path>` - Validate a config file
 * - `config apply [-p port] [--file path] [--replace]` - Apply config patch
 * - `init [-o path]` - Generate default config
 * - `service install` - Install system service
 * - `service uninstall` - Uninstall system service
 * - `service start` - Start system service
 * - `service stop` - Stop system service
 * - `service restart` - Restart system service
 * - `service status` - Query system service state
 *
 * @param descriptor - The component descriptor.
 * @param options - `catalog`: route the service calls through the catalog
 *   client, with an API key where its entries declare auth.
 * @returns A Commander program ready for custom commands and `.parse()`.
 * @throws Error when `catalog` lacks a standard entry.
 */
export function createServiceCli(
  descriptor: JeevesComponentDescriptor,
  options: ServiceCliOptions = {},
): Command {
  const api = serviceApi(descriptor.name, options.catalog);

  const program = new Command()
    .name(`jeeves-${descriptor.name}`)
    .description(`Jeeves ${descriptor.name} service CLI`)
    .version(descriptor.version)
    .enablePositionalOptions()
    .passThroughOptions();

  // --- start ---
  program
    .command('start')
    .description('Launch the service process (foreground)')
    .requiredOption('-c, --config <path>', 'Config file path')
    .option('-w, --workspace <path>', 'Workspace root path', DEFAULT_WORKSPACE)
    .option(
      '--config-root <path>',
      'Platform config root path',
      DEFAULT_CONFIG_ROOT,
    )
    .action(async (opts) => {
      init({ workspacePath: opts.workspace, configRoot: opts.configRoot });
      await descriptor.run(opts.config);
    });

  // --- status ---
  const statusCmd = program
    .command('status')
    .description('Probe service health and version')
    .option('-p, --port <port>', 'Service port', String(descriptor.defaultPort))
    .action(async (opts, command) => {
      const key = keyFor(command, api);
      try {
        const result = await api.call(opts.port, { entry: 'status' }, key);
        console.log(JSON.stringify(result, null, 2));
      } catch (err: unknown) {
        console.error(`Service unreachable: ${api.failure(err, key)}`);
        process.exitCode = 1;
      }
    });
  addKeyOption(statusCmd, api);

  // --- config ---
  const configCmd = program
    .command('config')
    .description('Query or manage service configuration')
    .argument('[jsonpath]', 'JSONPath expression')
    .option('-p, --port <port>', 'Service port', String(descriptor.defaultPort))
    .action(async (jsonpath, opts, command) => {
      const key = keyFor(command, api);
      const query = jsonpath ? { path: jsonpath } : {};
      try {
        const result = await api.call(
          opts.port,
          { entry: 'config', ...query },
          key,
        );
        console.log(JSON.stringify(result, null, 2));
      } catch (err: unknown) {
        console.error(`Config query failed: ${api.failure(err, key)}`);
        process.exitCode = 1;
      }
    });
  addKeyOption(configCmd, api);

  configCmd
    .command('validate')
    .description('Validate a config file against the schema')
    .requiredOption('-c, --config <path>', 'Config file path')
    .action((opts) => {
      try {
        const raw = readFileSync(opts.config, 'utf-8');
        const parsed: unknown = JSON.parse(raw);
        descriptor.configSchema.parse(parsed);
        console.log('Config is valid.');
      } catch (err: unknown) {
        console.error(`Validation failed: ${getErrorMessage(err)}`);
        process.exitCode = 1;
      }
    });

  const applyCmd = configCmd
    .command('apply')
    .description('Apply a config patch to the running service')
    .option('-p, --port <port>', 'Service port', String(descriptor.defaultPort))
    .option('-f, --file <path>', 'Config patch file (JSON)')
    .option('--replace', 'Replace entire config instead of merging')
    .action(async (opts, command) => {
      const key = keyFor(command, api);
      let patch: Record<string, unknown> = {};

      if (opts.file) {
        const raw = readFileSync(opts.file, 'utf-8');
        patch = JSON.parse(raw) as Record<string, unknown>;
      } else {
        // Read from stdin
        const chunks: Buffer[] = [];
        for await (const chunk of process.stdin) {
          chunks.push(chunk as Buffer);
        }
        const input = Buffer.concat(chunks).toString('utf-8').trim();
        if (input) {
          patch = JSON.parse(input) as Record<string, unknown>;
        }
      }

      const replace = opts.replace ? { replace: true as const } : {};
      try {
        const result = await api.call(
          opts.port,
          { entry: 'configApply', patch, ...replace },
          key,
        );
        console.log(JSON.stringify(result, null, 2));
      } catch (err: unknown) {
        console.error(`Config apply failed: ${api.failure(err, key)}`);
        process.exitCode = 1;
      }
    });
  addKeyOption(applyCmd, api);

  // --- init ---
  program
    .command('init')
    .description('Generate default config file')
    .option('-o, --output <path>', 'Output directory')
    .action((opts) => {
      const outputDir = opts.output ?? getComponentConfigDir(descriptor.name);
      mkdirSync(outputDir, { recursive: true });

      const configPath = join(outputDir, descriptor.configFileName);
      if (existsSync(configPath)) {
        console.log(`Config already exists at ${configPath}`);
        return;
      }

      const template = descriptor.initTemplate();
      writeFileSync(configPath, JSON.stringify(template, null, 2) + '\n');
      console.log(`Config written to ${configPath}`);
    });

  registerServiceCommands(program, descriptor);

  // Apply custom CLI commands if provided
  if (descriptor.customCliCommands) {
    descriptor.customCliCommands(program);
  }

  return program;
}
