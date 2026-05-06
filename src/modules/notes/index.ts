// Public surface of the notes module.
//
// Domain types (`Note`, `NoteFrontmatter`, port symbols) are exported so the
// RAGFlow adapter under shared/infrastructure/ragflow/adapters/ can implement
// the published-note port — same backend-isolation seam as other modules
// (SPEC §11.3).
//
// `ListPendingNotesUseCase` is exported because `lore status` (in cli/) reads
// the pending count via direct file inspection today; once it migrates to the
// use case, the use-case import path is ready.

export { NotesModule } from './notes.module';
export { Note, type NoteFrontmatter } from './domain/entities/note-frontmatter';
export { PendingNote } from './domain/entities/pending-note';
export {
  PENDING_NOTE_REPOSITORY,
  type PendingNoteRepository,
} from './domain/ports/pending-note.repository.port';
export {
  PUBLISHED_NOTE_REPOSITORY,
  type PublishedNoteRepository,
} from './domain/ports/published-note.repository.port';
export { NOTE_TYPES, type NoteType, isNoteType } from './domain/value-objects/note-type';
export { NOTE_STATUSES, type NoteStatus } from './domain/value-objects/note-status';
export { ListPendingNotesUseCase } from './application/list-pending.use-case';
