import { input } from '@inquirer/prompts';
import { SubCommand, CommandRunner, Option } from 'nest-commander';
import { InvalidDocIdError } from '@/shared/domain';
import {
  DeleteNoteUseCase,
  DeleteProductNotFoundError,
} from '../../application/delete-note.use-case';

interface DeleteOptions {
  yes?: boolean;
}

@SubCommand({
  name: 'delete',
  arguments: '<doc_id>',
  description: 'Hard-delete a note from RAGFlow. SPEC §9.7: no archive tier in v1.',
})
export class NotesDeleteCommand extends CommandRunner {
  constructor(private readonly del: DeleteNoteUseCase) {
    super();
  }

  async run(passed: string[], options: DeleteOptions): Promise<void> {
    const arg = passed[0];
    if (!arg) {
      // eslint-disable-next-line no-console
      console.error('Error: missing doc id. Usage: lore notes delete <doc_id> [--yes]');
      process.exit(1);
    }
    try {
      if (!options.yes) {
        const confirm = await input({ message: `Delete ${arg}? Type 'y' to confirm` });
        if (confirm.toLowerCase() !== 'y') {
          // eslint-disable-next-line no-console
          console.log('Aborted.');
          return;
        }
      }
      const docId = await this.del.execute(arg);
      // eslint-disable-next-line no-console
      console.log(`✓ Deleted ${docId}`);
    } catch (err) {
      if (err instanceof InvalidDocIdError || err instanceof DeleteProductNotFoundError) {
        // eslint-disable-next-line no-console
        console.error(`Error: ${err.message}`);
        process.exit(1);
      }
      throw err;
    }
  }

  @Option({ flags: '--yes', description: 'Skip the interactive confirmation.' })
  parseYes(): boolean {
    return true;
  }
}
