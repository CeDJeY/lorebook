import { SubCommand, CommandRunner, Option } from 'nest-commander';
import { ListPendingNotesUseCase } from '../../application/list-pending.use-case';

interface PendingOptions {
  count?: boolean;
  list?: boolean;
  json?: boolean;
}

@SubCommand({
  name: 'pending',
  description: 'Show pending notes (count or list).',
})
export class NotesPendingCommand extends CommandRunner {
  constructor(private readonly pending: ListPendingNotesUseCase) {
    super();
  }

  run(_passed: string[], options: PendingOptions): Promise<void> {
    if (options.count) {
      // eslint-disable-next-line no-console
      console.log(String(this.pending.count()));
      return Promise.resolve();
    }

    const items = this.pending.list();
    if (options.json) {
      // eslint-disable-next-line no-console
      console.log(
        JSON.stringify(
          items.map((p) => ({
            filename: p.filename,
            title: p.note.title,
            note_type: p.note.frontmatter.note_type,
            scope_level: p.note.frontmatter.scope_level,
            created_at: p.createdAt,
          })),
          null,
          2,
        ),
      );
      return Promise.resolve();
    }

    if (items.length === 0) {
      // eslint-disable-next-line no-console
      console.log('(no pending notes)');
      return Promise.resolve();
    }
    for (const p of items) {
      // eslint-disable-next-line no-console
      console.log(
        `${p.filename}\n  ${p.note.frontmatter.note_type} · ${p.note.frontmatter.scope_level} · ${p.note.title}`,
      );
    }
    return Promise.resolve();
  }

  @Option({ flags: '--count', description: 'Print only the pending count.' })
  parseCount(): boolean {
    return true;
  }
  @Option({ flags: '--list', description: 'List pending notes (default behavior; flag is for explicit clarity).' })
  parseList(): boolean {
    return true;
  }
  @Option({ flags: '--json', description: 'Emit JSON instead of a human-readable view.' })
  parseJson(): boolean {
    return true;
  }
}
