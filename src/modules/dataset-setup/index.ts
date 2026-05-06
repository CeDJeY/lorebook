// Public surface of the dataset-setup module.
//
// The port symbols, port interfaces, and `Dataset` entity are exposed so the
// RAGFlow adapters (in src/shared/infrastructure/ragflow/adapters/) can implement
// the ports without going through deep paths. This is the documented seam for
// backend-isolation per SPEC §11.3 — not a leak to other feature modules.

export { DatasetSetupModule } from './dataset-setup.module';
export { Dataset } from './domain/entities/dataset';
export { DATASET_REPOSITORY, type DatasetRepository } from './domain/ports/dataset.repository.port';
export { ListDatasetsUseCase } from './application/list-datasets.use-case';
export { DatasetsCacheService } from './infrastructure/datasets-cache.service';
export {
  PRODUCT_CREATOR,
  type ProductCreator,
  type CreateProductInput,
  type CreateProductResult,
} from './domain/ports/product-creator.port';
export { assertSlug, isValidSlug, InvalidSlugError } from './domain/slug';
export { SetupProductUseCase, ProductSlugTakenError } from './application/setup-product.use-case';
