export const DOCUMENT_META_FIELDS_WRITER = Symbol('DocumentMetaFieldsWriter');

export interface SetMetaFieldsInput {
  datasetId: string;
  documentId: string;
  patch: Record<string, unknown>;
  // When true, the adapter triggers RAGFlow's parse pipeline after writing
  // meta_fields IF the doc isn't already parsed (chunk_count === 0). Without
  // this, a freshly-tagged doc stays invisible to retrieval — the metadata is
  // there but there are no chunks to match against.
  //
  // Idempotent for already-parsed docs: skipped, returns indexTriggered=false.
  triggerIndexIfUnparsed?: boolean;
}

export interface SetMetaFieldsResult {
  // True iff the adapter actually called the parse endpoint as a side effect
  // of this write. Lets the caller surface "tagged + indexing started" in UI.
  indexTriggered: boolean;
}

export interface DocumentMetaFieldsWriter {
  // Read-modify-write for a doc's meta_fields. The adapter fetches the
  // current meta_fields, merges `patch` on top, and writes the merged blob
  // back. Existing fields not in `patch` are preserved — important for not
  // wiping LLM-auto-generated fields like `summary` / `tech_stack`.
  setMetaFields(input: SetMetaFieldsInput): Promise<SetMetaFieldsResult>;
}
