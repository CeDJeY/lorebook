// Public surface of the search module.
//
// Backend-agnostic types (`MetadataFilter`, `SearchService` port) are exported so
// the RAGFlow adapter under shared/infrastructure/ragflow/adapters/ can implement
// them — same seam as the dataset-setup module (SPEC §11.3).

export { SearchModule } from './search.module';
export type { FilterClause, FilterOp, MetadataFilter } from './domain/metadata-filter';
export {
  SEARCH_SERVICE,
  type BackendHit,
  type SearchService,
} from './domain/ports/search.service.port';
export { SearchHit } from './domain/entities/search-hit';
export { SearchUseCase, ManifestRequiredError } from './application/search.use-case';
export { ListUseCase } from './application/list.use-case';
export { FetchUseCase, FetchTargetNotFoundError } from './application/fetch.use-case';
