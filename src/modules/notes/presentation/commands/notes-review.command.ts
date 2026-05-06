import { spawnSync } from 'node:child_process';
import { input, select } from '@inquirer/prompts';
import { SubCommand, CommandRunner } from 'nest-commander';
import { colors } from '@/shared/infrastructure';
import { ListPendingNotesUseCase } from '../../application/list-pending.use-case';
import { ReviewPendingUseCase } from '../../application/review-pending.use-case';
import { PendingNote } from '../../domain/entities/pending-note';

@SubCommand({
  name: 'review',
  description: 'Interactive review of pending notes (keep/edit/drop/show/quit).',
})
export class NotesReviewCommand extends CommandRunner {
  constructor(
    private readonly pending: ListPendingNotesUseCase,
    private readonly review: ReviewPendingUseCase,
  ) {
    super();
  }

  async run(): Promise<void> {
    const items = this.pending.list();
    if (items.length === 0) {
      // eslint-disable-next-line no-console
      console.log('(no pending notes)');
      return;
    }
    // eslint-disable-next-line no-console
    console.log(`You have ${items.length} pending note(s).\n`);

    for (let i = 0; i < items.length; i += 1) {
      const p = items[i] as PendingNote;
      const header = `[${i + 1}/${items.length}] ${p.note.frontmatter.note_type} · ${p.note.frontmatter.scope_level} · "${p.note.title}"`;
      // eslint-disable-next-line no-console
      console.log(colors.bold(header));
      // eslint-disable-next-line no-console
      console.log(colors.dim(`  Saved ${p.createdAt}, file ${p.filename}`));

      // eslint-disable-next-line no-await-in-loop
      const action = await select({
        message: 'Action',
        choices: [
          { name: 'keep — upload to RAGFlow', value: 'keep' },
          { name: 'edit — open in $EDITOR (default: nano)', value: 'edit' },
          { name: 'drop — delete pending file', value: 'drop' },
          { name: 'show — print full body', value: 'show' },
          { name: 'quit — leave remaining drafts in place', value: 'quit' },
        ],
      });

      if (action === 'quit') {
        // eslint-disable-next-line no-console
        console.log(`Stopped. ${items.length - i} note(s) remain in pending.`);
        return;
      }
      if (action === 'show') {
        printNoteBody(p);
        i -= 1; // re-prompt this note
        continue;
      }
      if (action === 'edit') {
        // eslint-disable-next-line no-await-in-loop
        await editFile(p.path);
        // eslint-disable-next-line no-console
        console.log(colors.dim('Re-reading edited note…'));
        i -= 1; // re-list with the new contents
        continue;
      }
      if (action === 'drop') {
        // eslint-disable-next-line no-await-in-loop
        const confirm = await input({ message: `Delete ${p.filename}? Type 'y' to confirm` });
        if (confirm.toLowerCase() === 'y') {
          this.review.drop(p);
          // eslint-disable-next-line no-console
          console.log(colors.yellow(`Dropped ${p.filename}.`));
        } else {
          // eslint-disable-next-line no-console
          console.log(colors.dim('Skipped.'));
        }
        continue;
      }
      if (action === 'keep') {
        try {
          // eslint-disable-next-line no-await-in-loop
          const docId = await this.review.keep(p);
          // eslint-disable-next-line no-console
          console.log(colors.green(`✓ Uploaded as ${docId} — RAGFlow is parsing in the background.\n`));
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          // eslint-disable-next-line no-console
          console.error(colors.red(`✗ Upload failed: ${msg}`));
          // eslint-disable-next-line no-await-in-loop
          const cont = await input({ message: 'Continue with the next note? [y/n]' });
          if (cont.toLowerCase() !== 'y') return;
        }
      }
    }
    // eslint-disable-next-line no-console
    console.log(colors.green('All pending notes processed.'));
  }
}

// Print the note body framed with a colored bar so it's easy to spot in a
// scrollback full of other console noise. Each body line gets a left "│"
// gutter; header / footer divider lines mark the boundaries cleanly.
function printNoteBody(p: PendingNote): void {
  const title = `note body — ${p.filename}`;
  const divider = colors.cyan('─'.repeat(Math.min(72, Math.max(40, title.length + 4))));
  // eslint-disable-next-line no-console
  console.log('');
  // eslint-disable-next-line no-console
  console.log(colors.cyan(`┌─ ${colors.bold(title)} `));
  // eslint-disable-next-line no-console
  console.log(divider);
  for (const line of p.note.body.split('\n')) {
    // eslint-disable-next-line no-console
    console.log(colors.cyan('│ ') + line);
  }
  // eslint-disable-next-line no-console
  console.log(divider);
  // eslint-disable-next-line no-console
  console.log('');
}

// Open the file directly in the user's editor. spawnSync with stdio
// inheritance hands the terminal to the editor process; control returns when
// the editor exits.
//
// Resolution order (most-explicit first):
//   1. $EDITOR — user's explicit choice, respect it always.
//   2. $VISUAL — fallback for environments that set VISUAL but not EDITOR.
//   3. `nano` — sensible default; preinstalled on macOS and most Linux distros,
//              friendly to users who don't know vi keybindings.
//   4. `vi`  — last-resort fallback if nano is somehow missing.
function editFile(filePath: string): Promise<void> {
  const candidates = [process.env.EDITOR, process.env.VISUAL, 'nano', 'vi'].filter(
    (e): e is string => Boolean(e && e.trim().length > 0),
  );
  for (const editor of candidates) {
    const result = spawnSync(editor, [filePath], { stdio: 'inherit' });
    // status === null when the editor binary couldn't be found at all (ENOENT).
    // Any non-null status (0 = clean exit, non-zero = user :cq, etc.) means the
    // editor ran — we're done. Only fall through to the next candidate when
    // the editor literally couldn't be launched.
    if (result.status !== null) return Promise.resolve();
  }
  // eslint-disable-next-line no-console
  console.error(
    colors.red('Could not launch any editor — tried: ' + candidates.join(', ') + '. Edit the file manually: ' + filePath),
  );
  return Promise.resolve();
}
