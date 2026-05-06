// What audit needs from RAGFlow: every document with its metadata fields.
// Backend-agnostic so the same use case could later inspect a different store.

export const DOCUMENT_INVENTORY = Symbol('DocumentInventory');

export interface InventoryDocument {
  id: string;
  name: string;
  metaFields: Record<string, unknown>;
}

export interface DocumentInventory {
  listAll(datasetId: string): Promise<InventoryDocument[]>;
}
