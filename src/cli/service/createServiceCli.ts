/**
 * Factory for the standard Jeeves service CLI.
 *
 * @remarks
 * Produces a Commander program with all standard commands from
 * a component descriptor. Components add domain-specific commands
 * via `descriptor.customCliCommands`. Given the component's catalog,
 * `status`, `config` and `config apply` call the service through its
 * catalog client, each taking an API key when its own entry declares auth;
 * `apiKey` keeps a component's own key flag, variable, sources and hint.
 *
 * @module
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Command } from '@commander-js/extra-typings';

import type { JeevesComponentDescriptor } from '../../component/descriptor.js';
import { getComponentConfigDir, init } from '../../init.js';
import { getErrorMessage } from '../../utils.js';
import {
  DEFAULT_CONFIG_ROOT,
  DEFAULT_WORKSPACE,
} from '../jeeves/cliDefaults.js';
import { serviceApi, type ServiceApiEntry } from './serviceApi.js';
import { runServiceCall, type ServiceCallContext } from './serviceCall.js';
import {
  parseServiceCliOptions,
  type ServiceCliOptions,
} from './serviceCliOptions.js';
import { registerServiceCommands } from './serviceCommands.js';
import { addKeyOptions, serviceKey } from './serviceKey.js';

export type {
  ApiKeyHint,
  ApiKeyResolver,
  ServiceCliApiKeyOptions,
  ServiceCliOptions,
} from './serviceCliOptions.js';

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
 *   client, with an API key on each command whose entry declares auth;
 *   `apiKey`: that key's flag, variable, extra sources and refusal hint.
 * @returns A Commander program ready for custom commands and `.parse()`.
 * @throws TypeError when an option is invalid (including `apiKey` flags or
 *   options that clash with a command's own); Error when `catalog` lacks a
 *   standard entry.
 */
export function createServiceCli(
  descriptor: JeevesComponentDescriptor,
  options: ServiceCliOptions = {},
): Command {
  const { catalog, apiKey } = parseServiceCliOptions(options);
  const ctx: ServiceCallContext = {
    api: serviceApi(catalog),
    key: serviceKey(descriptor.name, apiKey),
  };
  /** Add the key options to a command whose entry takes a key. */
  const keyed = (
    command: Parameters<typeof addKeyOptions>[0],
    entry: ServiceApiEntry,
  ): void => {
    if (!ctx.api.takesKey(entry)) return;
    try {
      addKeyOptions(command, ctx.key);
    } catch (err: unknown) {
      // A key flag or extra option clashing with the command's own.
      throw new TypeError(`createServiceCli: apiKey ${getErrorMessage(err)}`, {
        cause: err,
      });
    }
  };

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
      await runServiceCall(
        ctx,
        command.opts(),
        opts.port,
        { entry: 'status' },
        'Service unreachable',
      );
    });
  keyed(statusCmd, 'status');

  // --- config ---
  const configCmd = program
    .command('config')
    .description('Query or manage service configuration')
    .argument('[jsonpath]', 'JSONPath expression')
    .option('-p, --port <port>', 'Service port', String(descriptor.defaultPort))
    .action(async (jsonpath, opts, command) => {
      const query = jsonpath ? { path: jsonpath } : {};
      await runServiceCall(
        ctx,
        command.opts(),
        opts.port,
        { entry: 'config', ...query },
        'Config query failed',
      );
    });
  keyed(configCmd, 'config');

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
      await runServiceCall(
        ctx,
        command.opts(),
        opts.port,
        { entry: 'configApply', patch, ...replace },
        'Config apply failed',
      );
    });
  keyed(applyCmd, 'configApply');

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
