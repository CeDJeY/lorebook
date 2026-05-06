import { SubCommand, CommandRunner, Option } from 'nest-commander';
import { FetchTargetNotFoundError } from '@/modules/search';
import { InvalidDocIdError } from '@/shared/domain';
import { GetNoteUseCase } from '../../application/get-note.use-case';

interface GetOptions {
  json?: boolean;
}

@SubCommand({
  name: 'get',
  arguments: '<doc_id>',
  description: 'Fetch a note by id (<product-slug>:<doc_id>) and print its body to stdout.',
})
export class NotesGetCommand extends CommandRunner {
  constructor(private readonly get: GetNoteUseCase) {
    super();
  }

  async run(passed: string[], options: GetOptions): Promise<void> {
    const arg = passed[0];
    if (!arg) {
      // eslint-disable-next-line no-console
      console.error('Error: missing doc id. Usage: lore notes get <product-slug>:<doc_id>');
      process.exit(1);
    }
    try {
      const result = await this.get.execute(arg);
      if (options.json) {
        // eslint-disable-next-line no-console
        console.log(
          JSON.stringify(
            {
              parsed: result.note
                ? { title: result.note.title, frontmatter: result.note.frontmatter, body: result.note.body }
                : null,
              raw: result.raw,
            },
            null,
            2,
          ),
        );
      } else {
        process.stdout.write(result.raw);
      }
    } catch (err) {
      if (err instanceof InvalidDocIdError || err instanceof FetchTargetNotFoundError) {
        // eslint-disable-next-line no-console
        console.error(`Error: ${err.message}`);
        process.exit(1);
      }
      throw err;
    }
  }

  @Option({ flags: '--json', description: 'Emit a JSON envelope with both the parsed note and the raw bytes.' })
  parseJson(): boolean {
    return true;
  }
}
