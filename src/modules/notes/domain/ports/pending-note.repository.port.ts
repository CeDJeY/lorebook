import { Note } from '../entities/note-frontmatter';
import { PendingNote } from '../entities/pending-note';

export const PENDING_NOTE_REPOSITORY = Symbol('PendingNoteRepository');

export interface PendingNoteRepository {
  // Returns the directory holding pending notes (for messaging).
  pendingDir(): string;

  // Writes a new pending note. Returns the created PendingNote (with assigned filename).
  // Filename follows SPEC §9.5: note__<YYYY-MM-DD>__<note_type>__<short-slug>.md.
  create(note: Note): PendingNote;

  // Lists all pending notes, sorted by createdAt ascending.
  list(): PendingNote[];

  // Returns the count of pending notes — cheap operation for `lore status`.
  count(): number;

  // Reads a single pending note by filename, or null if not present.
  read(filename: string): PendingNote | null;

  // Removes a pending note (used by `lore notes review` after upload or drop).
  remove(filename: string): void;
}
