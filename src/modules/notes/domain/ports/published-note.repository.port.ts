export const PUBLISHED_NOTE_REPOSITORY = Symbol('PublishedNoteRepository');

// What `lore notes review`, `supersede`, `delete` need from RAGFlow. The use
// case serializes the Note → markdown string and picks the filename so this
// port stays free of domain class imports (avoids the runtime-cycle pattern
// hit on Day 5).
export interface PublishedNoteRepository {
  // Upload a fully-serialized note and tag it with `meta_fields` in one call.
  // Returns the backend's raw document id. The adapter handles RAGFlow's
  // two-step upload-then-PATCH dance internally.
  upload(args: {
    datasetId: string;
    filename: string;
    content: string;
    metaFields: Record<string, unknown>;
  }): Promise<string>;

  // Read-modify-write of `meta_fields` for an existing note (used by supersede).
  // The adapter reads the current meta, merges `metaPatch` into it, and writes
  // the merged blob back — RAGFlow's PATCH replaces the whole `meta_fields`
  // object, so a naive PATCH would erase fields outside `metaPatch`.
  updateMetadata(datasetId: string, rawDocId: string, metaPatch: Record<string, unknown>): Promise<void>;

  // Hard delete a note. SPEC §9.7: no archive tier in v1.
  delete(datasetId: string, rawDocId: string): Promise<void>;
}
