import 'reflect-metadata';
import { CommandFactory } from 'nest-commander';
import { AppModule } from './app.module';

const VERSION = process.env.npm_package_version ?? '0.1.0';

interface CommanderError extends Error {
  code?: string;
  exitCode?: number;
}

/**
 * Commander signals --version, --help, and unknown-command via thrown
 * `CommanderError`s carrying `code: "commander.*"` and an `exitCode`.
 * For help/version (exitCode 0) we exit silently — the message has already
 * been printed by Commander itself.
 */
function isCommanderExitError(err: unknown): err is CommanderError {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as CommanderError;
  return typeof e.code === 'string' && e.code.startsWith('commander.');
}

async function bootstrap(): Promise<void> {
  await CommandFactory.run(AppModule, {
    cliName: 'lore',
    version: VERSION,
    logger: ['error', 'warn'],
    errorHandler: (err: Error) => {
      if (isCommanderExitError(err)) {
        process.exit(err.exitCode ?? 0);
      }
      // eslint-disable-next-line no-console
      console.error(`Error: ${err.message}`);
      process.exit(1);
    },
  });
}

void bootstrap();
