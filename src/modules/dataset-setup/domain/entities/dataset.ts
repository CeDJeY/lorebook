// Backend-agnostic dataset entity. The RAGFlow shape is mapped into this
// at the adapter boundary so domain/application/presentation never see
// snake_case or RAGFlow-specific fields.
//
// `productSlug` is non-null when the dataset is a recognized Lorebook product
// (i.e. it contains a parsable `_lorebook-config.json`). Datasets that just
// happen to live in the same RAGFlow account but aren't Lorebook products have
// `productSlug = null`. The annotation is computed by ListDatasetsUseCase, not
// by the adapter — adapters return a plain dataset shape and the use case
// joins it with the product catalog before caching/returning.
export class Dataset {
  constructor(
    public readonly id: string,
    public readonly name: string,
    public readonly description: string | null,
    public readonly documentCount: number,
    public readonly chunkCount: number,
    public readonly embeddingModel: string | null,
    public readonly productSlug: string | null = null,
  ) {}
}
