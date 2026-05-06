// Port for `lore setup-product`. Combines two read+write needs:
//   - listEmbeddingModels(): for the prompt's choices.
//   - createProductDataset(): create the RAGFlow dataset and seed it with
//     `_lorebook-config.json`. Atomic enough — rollback notes in the impl.

export const PRODUCT_CREATOR = Symbol('ProductCreator');

export interface CreateProductInput {
  slug: string;                   // product + dataset name; validated by use case
  description: string;
  embeddingModel: string;         // e.g. "jina-embeddings-v4@Jina"
  initialProject: string;
  initialRepository: string;
  // Embedded into _lorebook-config.json. Pulled from SPEC §3.3 default if not given.
  docTypes?: string[];
}

export interface CreateProductResult {
  datasetId: string;
  datasetName: string;
  configDocId: string;
}

export interface ProductCreator {
  listEmbeddingModels(): Promise<string[]>;
  createProductDataset(input: CreateProductInput): Promise<CreateProductResult>;
}
