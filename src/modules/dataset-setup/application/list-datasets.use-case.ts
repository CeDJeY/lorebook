import { Inject, Injectable } from '@nestjs/common';
import { PRODUCT_CATALOG_READER, ProductCatalogReader } from '@/shared/contracts';
import { Dataset } from '../domain/entities/dataset';
import { DATASET_REPOSITORY, DatasetRepository } from '../domain/ports/dataset.repository.port';
import { DatasetsCacheService } from '../infrastructure/datasets-cache.service';

export interface ListDatasetsOptions {
  forceRefresh?: boolean;
  // Default behavior: only datasets that contain a parsable `_lorebook-config.json`
  // are returned. `lore datasets` filters this way so the user only sees their
  // Lorebook products. Pass `true` to include every dataset visible to the API
  // key (used by `lore datasets --all` for debugging "I uploaded the config but
  // it's not showing up" cases).
  includeNonLorebook?: boolean;
}

@Injectable()
export class ListDatasetsUseCase {
  constructor(
    @Inject(DATASET_REPOSITORY) private readonly repo: DatasetRepository,
    @Inject(PRODUCT_CATALOG_READER) private readonly catalogs: ProductCatalogReader,
    private readonly cache: DatasetsCacheService,
  ) {}

  async execute(opts: ListDatasetsOptions = {}): Promise<Dataset[]> {
    let annotated: Dataset[];
    if (!opts.forceRefresh) {
      const cached = this.cache.read();
      if (cached) {
        annotated = cached;
      } else {
        annotated = await this.fetchAndAnnotate();
        this.cache.write(annotated);
      }
    } else {
      annotated = await this.fetchAndAnnotate();
      this.cache.write(annotated);
    }

    if (opts.includeNonLorebook) return annotated;
    return annotated.filter((d) => d.productSlug !== null);
  }

  private async fetchAndAnnotate(): Promise<Dataset[]> {
    // Two parallel fetches — listing all datasets is cheap; the catalog probe
    // costs one round-trip per dataset (looking for `_lorebook-config.json`).
    // Fan out so the slowest call is the bound, not the sum.
    const [raw, products] = await Promise.all([this.repo.list(), this.catalogs.listProducts()]);
    const slugById = new Map(products.map((p) => [p.datasetId, p.catalog.product]));
    return raw.map(
      (d) =>
        new Dataset(
          d.id,
          d.name,
          d.description,
          d.documentCount,
          d.chunkCount,
          d.embeddingModel,
          slugById.get(d.id) ?? null,
        ),
    );
  }
}
