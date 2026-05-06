import { Module } from '@nestjs/common';
import { PRODUCT_CATALOG_READER } from '@/shared/contracts';
import {
  RagflowDatasetRepository,
  RagflowModule,
  RagflowProductCatalogRepository,
  RagflowProductCreator,
} from '@/shared/infrastructure';
import { ListDatasetsUseCase } from './application/list-datasets.use-case';
import { SetupProductUseCase } from './application/setup-product.use-case';
import { DATASET_REPOSITORY } from './domain/ports/dataset.repository.port';
import { PRODUCT_CREATOR } from './domain/ports/product-creator.port';
import { DatasetsCacheService } from './infrastructure/datasets-cache.service';
import { DatasetsCommand } from './presentation/commands/datasets.command';
import { SetupProductCommand } from './presentation/commands/setup-product.command';

// Owns:
//   - `lore datasets [refresh] [--all]` — list Lorebook products (or all datasets visible to API key)
//   - `lore setup-product <slug>`        — create a new dataset wired up as a Lorebook product
//
// The dataset metadata "schema" subsystem was retired (see SPEC §3.4): RAGFlow
// has no schema concept — what matters is per-doc `meta_fields`, which is
// audited by `lore audit` and set programmatically by `lore notes`.
@Module({
  imports: [RagflowModule],
  providers: [
    ListDatasetsUseCase,
    SetupProductUseCase,
    DatasetsCacheService,
    { provide: DATASET_REPOSITORY, useExisting: RagflowDatasetRepository },
    { provide: PRODUCT_CREATOR, useExisting: RagflowProductCreator },
    { provide: PRODUCT_CATALOG_READER, useExisting: RagflowProductCatalogRepository },
    DatasetsCommand,
    SetupProductCommand,
  ],
  exports: [ListDatasetsUseCase, DatasetsCacheService, SetupProductUseCase],
})
export class DatasetSetupModule {}
