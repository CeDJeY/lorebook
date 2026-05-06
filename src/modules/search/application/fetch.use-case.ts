import { Inject, Injectable } from '@nestjs/common';
import { PRODUCT_CATALOG_READER, ProductCatalogReader } from '@/shared/contracts';
import { DocId } from '@/shared/domain';
import { SEARCH_SERVICE, SearchService } from '../domain/ports/search.service.port';

export class FetchTargetNotFoundError extends Error {
  constructor(productSlug: string) {
    super(
      `Product "${productSlug}" is not visible (no dataset has a matching _lorebook-config.json). ` +
        'Run `lore datasets` to inspect what is available.',
    );
    this.name = 'FetchTargetNotFoundError';
  }
}

export interface FetchResult {
  docId: DocId;
  contentBytes: string;
}

@Injectable()
export class FetchUseCase {
  constructor(
    @Inject(PRODUCT_CATALOG_READER) private readonly catalogs: ProductCatalogReader,
    @Inject(SEARCH_SERVICE) private readonly search: SearchService,
  ) {}

  async execute(rawDocId: string): Promise<FetchResult> {
    const docId = DocId.parse(rawDocId);
    const product = await this.catalogs.getByProductSlug(docId.product);
    if (!product) throw new FetchTargetNotFoundError(docId.product);
    const content = await this.search.downloadDocument(product.datasetId, docId.raw);
    return { docId, contentBytes: content };
  }
}
