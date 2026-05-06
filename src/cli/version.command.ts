import { Command, CommandRunner } from 'nest-commander';

/**
 * Subcommand: `lore version`. Provided as an explicit alternative to
 * Commander's `--version` flag (configured at the runner level).
 */
@Command({ name: 'version', description: 'Print Lorebook version' })
export class VersionCommand extends CommandRunner {
  run(): Promise<void> {
    // eslint-disable-next-line no-console
    console.log(process.env.npm_package_version ?? '0.1.0');
    return Promise.resolve();
  }
}
