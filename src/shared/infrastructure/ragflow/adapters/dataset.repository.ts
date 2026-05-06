import { Injectable } from '@nestjs/common';
// type-only imports — runtime cycle would otherwise reload the consuming module
// barrel before its module class is defined. TS erases these at compile time.
import type { Dataset, DatasetRepository } from '@/modules/dataset-setup';
import { RagflowClient } from '../ragflow.client';
import { RagflowDataset } from '../types/responses';

@Injectable()
export class RagflowDatasetRepository implements DatasetRepository {
  constructor(private readonly client: RagflowClient) {}

  async list(): Promise<Dataset[]> {
    const raw = await this.client.listDatasets();
    return raw.map(toDomain);
  }
}

// Returns a structurally-compatible POJO (Dataset is a plain class with only
// public-readonly fields, so structural typing accepts it). Use cases can wrap
// in `new Dataset(...)` if class identity matters; v1 callers don't.
//
// `productSlug` is left null here — the adapter doesn't know about Lorebook
// catalogs. ListDatasetsUseCase joins the result with ProductCatalogReader to
// fill in the slug for datasets that contain `_lorebook-config.json`.
function toDomain(d: RagflowDataset): Dataset {
  return {
    id: d.id,
    name: d.name,
    description: d.description ?? null,
    documentCount: d.document_count ?? 0,
    chunkCount: d.chunk_count ?? 0,
    embeddingModel: d.embedding_model ?? null,
    productSlug: null,
  };
}
