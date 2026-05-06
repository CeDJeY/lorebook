import { SubCommand, CommandRunner } from 'nest-commander';

// `lore notes update` is intentionally not implemented in v1.
//
// RAGFlow's document model is append-only at the content level — there is no
// REST endpoint to overwrite a document's bytes (only metadata via
// `PUT /datasets/{id}/documents/{doc_id}`, which doesn't take a new file).
// The right v1 path for content edits is `lore notes supersede` — produces
// a new note and links the old one as superseded, preserving history.
//
// Re-evaluate when RAGFlow adds an in-place content-update endpoint.
@SubCommand({
  name: 'update',
  arguments: '<doc_id>',
  description: 'Edit a published note in place. NOT IMPLEMENTED in v1 — use `lore notes supersede` instead.',
})
export class NotesUpdateCommand extends CommandRunner {
  run(): Promise<void> {
    // eslint-disable-next-line no-console
    console.error(
      'Error: `lore notes update` is not implemented in v1. RAGFlow has no in-place ' +
        'content-update endpoint; use `lore notes supersede <old_id> --by <new_id>` instead.',
    );
    process.exit(1);
  }
}
