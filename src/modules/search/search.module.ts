import { Module } from '@nestjs/common';
import { PRODUCT_CATALOG_READER } from '@/shared/contracts';
import {
  RagflowModule,
  RagflowProductCatalogRepository,
  RagflowSearchService,
} from '@/shared/infrastructure';
import { FetchUseCase } from './application/fetch.use-case';
import { ListUseCase } from './application/list.use-case';
import { SearchUseCase } from './application/search.use-case';
import { SEARCH_SERVICE } from './domain/ports/search.service.port';
import { FetchCommand } from './presentation/commands/fetch.command';
import { ListCommand } from './presentation/commands/list.command';
import { SearchCommand } from './presentation/commands/search.command';

// Owns:
//   - `lore search`  — tier-walked retrieval (SPEC §4)
//   - `lore list`    — list documents in scope
//   - `lore fetch`   — download a document by user-facing doc id
@Module({
  imports: [RagflowModule],
  providers: [
    SearchUseCase,
    ListUseCase,
    FetchUseCase,
    { provide: SEARCH_SERVICE, useExisting: RagflowSearchService },
    { provide: PRODUCT_CATALOG_READER, useExisting: RagflowProductCatalogRepository },
    SearchCommand,
    ListCommand,
    FetchCommand,
  ],
  exports: [SearchUseCase, ListUseCase, FetchUseCase],
})
export class SearchModule {}
