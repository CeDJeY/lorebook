import { SubCommand, CommandRunner, Option } from 'nest-commander';
import { InvalidDocIdError } from '@/shared/domain';
import {
  SupersedeMismatchedProductsError,
  SupersedeNoteUseCase,
  SupersedeProductNotFoundError,
} from '../../application/supersede-note.use-case';

interface SupersedeOptions {
  by?: string;
}

@SubCommand({
  name: 'supersede',
  arguments: '<doc_id>',
  description: 'Mark a note as superseded by another. Sets note_status=superseded and superseded_by.',
})
export class NotesSupersedeCommand extends CommandRunner {
  constructor(private readonly supersede: SupersedeNoteUseCase) {
    super();
  }

  async run(passed: string[], options: SupersedeOptions): Promise<void> {
    const oldId = passed[0];
    const newId = options.by;
    if (!oldId || !newId) {
      // eslint-disable-next-line no-console
      console.error('Error: usage: lore notes supersede <old_id> --by <new_id>');
      process.exit(1);
    }
    try {
      const r = await this.supersede.execute(oldId, newId);
      // eslint-disable-next-line no-console
      console.log(`✓ ${r.oldId} → superseded by ${r.newId}`);
    } catch (err) {
      if (
        err instanceof InvalidDocIdError ||
        err instanceof SupersedeMismatchedProductsError ||
        err instanceof SupersedeProductNotFoundError
      ) {
        // eslint-disable-next-line no-console
        console.error(`Error: ${err.message}`);
        process.exit(1);
      }
      throw err;
    }
  }

  @Option({ flags: '--by <doc_id>', description: 'The id of the note that supersedes this one.' })
  parseBy(val: string): string {
    return val;
  }
}
