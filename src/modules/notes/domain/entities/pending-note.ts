import { Note } from './note-frontmatter';

// A note that lives only on the local filesystem under .lorebook/notes/pending/.
// Promoted to a published note (uploaded to RAGFlow) by `lore notes review`.
//
// `path` and `filename` are infrastructure concerns but exposed in the entity
// so the review command can show the user where the file came from.
export class PendingNote {
  constructor(
    public readonly note: Note,
    public readonly filename: string,         // base name, e.g. note__2026-04-29__decision__foo.md
    public readonly path: string,             // absolute path
    public readonly createdAt: string,        // ISO timestamp
  ) {}
}
