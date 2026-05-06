import { Command, CommandRunner, Option } from 'nest-commander';
import {
  InstallSkillResult,
  InstallSkillUseCase,
  SkillSourceNotFoundError,
} from '../../application/install-skill.use-case';

interface InstallSkillOptions {
  target?: string;
  json?: boolean;
}

@Command({
  name: 'install-skill',
  description: 'Copy the bundled `skill/` directory to ~/.claude/skills/lorebook/ (or --target).',
})
export class InstallSkillCommand extends CommandRunner {
  constructor(private readonly install: InstallSkillUseCase) {
    super();
  }

  run(_passed: string[], options: InstallSkillOptions): Promise<void> {
    let result: InstallSkillResult;
    try {
      result = this.install.execute({ target: options.target });
    } catch (err) {
      if (err instanceof SkillSourceNotFoundError) {
        // eslint-disable-next-line no-console
        console.error(`Error: ${err.message}`);
        process.exit(1);
      }
      throw err;
    }
    if (options.json) {
      // eslint-disable-next-line no-console
      console.log(JSON.stringify(result, null, 2));
    } else {
      // eslint-disable-next-line no-console
      console.log(
        `✓ Installed Lorebook skill\n  source: ${result.source}\n  target: ${result.target}\n  files:  ${result.filesWritten.join(', ')}`,
      );
    }
    return Promise.resolve();
  }

  @Option({
    flags: '--target <path>',
    description: 'Override install location (default ~/.claude/skills/lorebook/).',
  })
  parseTarget(val: string): string {
    return val;
  }
  @Option({ flags: '--json', description: 'Emit JSON instead of a human-readable view.' })
  parseJson(): boolean {
    return true;
  }
}
