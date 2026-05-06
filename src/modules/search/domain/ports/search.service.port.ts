import { MetadataFilter } from '../metadata-filter';

export const SEARCH_SERVICE = Symbol('SearchService');

// Backend-agnostic retrieval. Returns chunks (one per match), not docs.
export interface BackendHit {
  docId: string;       // raw backend id; the use case prepends the product slug
  docName: string;
  snippet: string;
  similarity: number;
}

export interface SearchService {
  retrieve(args: {
    question: string;
    datasetIds: string[];
    filter?: MetadataFilter;
    topK?: number;
    similarityThreshold?: number;
  }): Promise<BackendHit[]>;

  // Document-level listing (used by `lore list`). Returns one entry per matching
  // document, regardless of how many chunks matched.
  listDocuments(args: {
    datasetIds: string[];
    filter?: MetadataFilter;
    limit?: number;
  }): Promise<BackendHit[]>;

  // Download raw bytes of a document and return as text (UTF-8). Used by `lore fetch`.
  downloadDocument(datasetId: string, documentId: string): Promise<string>;
}
