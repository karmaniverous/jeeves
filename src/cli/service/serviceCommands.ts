/**
 * The service CLI's `service` subcommands: install, uninstall, start, stop,
 * restart and status of the component's system service, through core's
 * service manager (NSSM on Windows, systemd elsewhere).
 *
 * @module
 */

import type { Command } from '@commander-js/extra-typings';

import {
  getEffectiveServiceName,
  type JeevesComponentDescriptor,
} from '../../component/descriptor.js';
import {
  createServiceManager,
  type ServiceManager,
} from '../../service/createServiceManager.js';
import { getErrorMessage } from '../../utils.js';

function handleCommandError(action: string, err: unknown): void {
  console.error(`${action} failed: ${getErrorMessage(err)}`);
  process.exitCode = 1;
}

/**
 * Add `service install|uninstall|start|stop|restart|status` to a program.
 *
 * @param program - The service CLI program.
 * @param descriptor - The component descriptor.
 */
export function registerServiceCommands(
  program: Command,
  descriptor: JeevesComponentDescriptor,
): void {
  const defaultServiceName = getEffectiveServiceName(descriptor);
  const serviceCmd = program
    .command('service')
    .description('System service management');

  const svcManager: ServiceManager = createServiceManager(descriptor);

  serviceCmd
    .command('install')
    .description('Install as a system service')
    .option('-c, --config <path>', 'Config file path')
    .option('-n, --name <name>', 'Service name', defaultServiceName)
    .action((opts) => {
      try {
        const result = svcManager.install({
          name: opts.name,
          configPath: opts.config,
        });
        console.log(result.message);
      } catch (err: unknown) {
        handleCommandError('Install', err);
      }
    });

  serviceCmd
    .command('uninstall')
    .description('Uninstall the system service')
    .option('-n, --name <name>', 'Service name', defaultServiceName)
    .action((opts) => {
      try {
        svcManager.uninstall({ name: opts.name });
        console.log(`Service "${opts.name}" uninstalled.`);
      } catch (err: unknown) {
        handleCommandError('Uninstall', err);
      }
    });

  serviceCmd
    .command('start')
    .description('Start the system service')
    .option('-n, --name <name>', 'Service name', defaultServiceName)
    .action((opts) => {
      try {
        svcManager.start({ name: opts.name });
        console.log(`Service "${opts.name}" started.`);
      } catch (err: unknown) {
        handleCommandError('Start', err);
      }
    });

  serviceCmd
    .command('stop')
    .description('Stop the system service')
    .option('-n, --name <name>', 'Service name', defaultServiceName)
    .action((opts) => {
      try {
        svcManager.stop({ name: opts.name });
        console.log(`Service "${opts.name}" stopped.`);
      } catch (err: unknown) {
        handleCommandError('Stop', err);
      }
    });

  serviceCmd
    .command('restart')
    .description('Restart the system service')
    .option('-n, --name <name>', 'Service name', defaultServiceName)
    .action((opts) => {
      try {
        svcManager.restart({ name: opts.name });
        console.log(`Service "${opts.name}" restarted.`);
      } catch (err: unknown) {
        handleCommandError('Restart', err);
      }
    });

  serviceCmd
    .command('status')
    .description('Query system service state')
    .option('-n, --name <name>', 'Service name', defaultServiceName)
    .action((opts) => {
      try {
        const { state, scope, unit } = svcManager.statusDetail({
          name: opts.name,
        });
        const where = scope ? ` (${scope} unit ${unit})` : '';
        console.log(`Service "${opts.name}": ${state}${where}`);
      } catch (err: unknown) {
        handleCommandError('Status', err);
      }
    });
}
