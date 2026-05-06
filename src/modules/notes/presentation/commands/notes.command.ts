import { Command, CommandRunner } from 'nest-commander';
import { NotesDeleteCommand } from './notes-delete.command';
import { NotesDraftCommand } from './notes-draft.command';
import { NotesGetCommand } from './notes-get.command';
import { NotesPendingCommand } from './notes-pending.command';
import { NotesReviewCommand } from './notes-review.command';
import { NotesSearchCommand } from './notes-search.command';
import { NotesSupersedeCommand } from './notes-supersede.command';
import { NotesUpdateCommand } from './notes-update.command';

// Parent for `lore notes <subcommand>`. Bare `lore notes` shows usage.
@Command({
  name: 'notes',
  description: 'Manage Lorebook notes (drafts, review, search, lifecycle).',
  subCommands: [
    NotesDraftCommand,
    NotesPendingCommand,
    NotesReviewCommand,
    NotesSearchCommand,
    NotesGetCommand,
    NotesUpdateCommand,
    NotesSupersedeCommand,
    NotesDeleteCommand,
  ],
})
export class NotesCommand extends CommandRunner {
  run(): Promise<void> {
    // eslint-disable-next-line no-console
    console.log(
      'Usage: lore notes <subcommand>\n' +
        '  draft      Create a pending note\n' +
        '  pending    Show pending notes (count or list)\n' +
        '  review     Interactive review of pending notes\n' +
        '  search     Search published notes\n' +
        '  get        Fetch a note by id\n' +
        '  supersede  Mark a note as superseded\n' +
        '  delete     Hard-delete a note\n' +
        '  update     (not implemented in v1 — use supersede)\n' +
        '\nRun `lore notes <subcommand> --help` for details.',
    );
    return Promise.resolve();
  }
}
