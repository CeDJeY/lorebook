export const DOCUMENT_CLASSIFIER = Symbol('DocumentClassifier');

export interface ClassifierInput {
  filename: string;
  // Pass the dataset id and doc id so the adapter can lazily download body.
  // Avoids forcing every caller to fetch content even when LLM is unavailable.
  datasetId: string;
  documentId: string;
}

// The classifier identifies *which doc_types apply* to the document, ordered
// most-applicable first. Lorebook v1 stores only one `doc_type` per document
// (the user picks the primary from this list), but the LLM is encouraged to
// surface all plausible types so the user sees alternatives in the picker.
//
// `scope_level` is intentionally NOT classified by the LLM — it depends on
// hierarchy (which repo / project / product the doc serves) that the LLM has
// no reliable way to infer from doc content. The user picks scope manually.
export interface Classification {
  docTypeSuggestions: string[];
  reasoning: string;
}

export interface DocumentClassifier {
  // Whether this classifier can actually classify. v1: always true (we route
  // through RAGFlow's LLM, which is either configured or not — failures are
  // detected per-call and surfaced as null). Kept on the port for future
  // classifiers that might want a cheap up-front gate.
  isAvailable(): boolean;

  // Returns suggested doc_types ordered most-applicable first, or null if the
  // classifier couldn't produce anything usable (network error, malformed
  // response, all suggestions invalid). Callers fall back to a full manual
  // picker on null.
  classify(input: ClassifierInput): Promise<Classification | null>;
}
