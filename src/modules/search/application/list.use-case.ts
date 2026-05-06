import { Inject, Injectable } from '@nestjs/common';
import {
  MANIFEST_READER,
  ManifestReader,
  PRODUCT_CATALOG_READER,
  ProductCatalogReader,
} from '@/shared/contracts';
import { UserScope } from '@/shared/domain';
import { SEARCH_SERVICE, SearchService } from '../domain/ports/search.service.port';
import { ManifestRequiredError } from './search.use-case';

export interface ListInput {
  scope: UserScope;
  limit: number;
}

export interface ListItem {
  docId: string;     // <product-slug>:<raw>
  docName: string;
}

@Injectable()
export class ListUseCase {
  constructor(
    @Inject(MANIFEST_READER) private readonly manifest: ManifestReader,
    @Inject(PRODUCT_CATALOG_READER) private readonly catalogs: ProductCatalogReader,
    @Inject(SEARCH_SERVICE) private readonly search: SearchService,
  ) {}

  // v1 list is intentionally minimal: enumerates documents in the user's
  // product dataset, no metadata filtering. Filtering by tier is a Day 6+
  // enhancement once we lean on per-doc metadata for filtering.
  async execute(input: ListInput): Promise<ListItem[]> {
    const m = this.manifest.readData();
    if (!m) throw new ManifestRequiredError(this.manifest.path());

    const product = await this.catalogs.getByProductSlug(m.self.product);
    if (!product) {
      throw new Error(
        `Manifest declares product="${m.self.product}" but no dataset has a matching _lorebook-config.json.`,
      );
    }

    // For `--scope global` we'd want to fan out across all datasets — defer
    // until v0.2 once cross-product listings are actually used.
    void input.scope;

    const docs = await this.search.listDocuments({
      datasetIds: [product.datasetId],
      limit: input.limit,
    });
    return docs.map((d) => ({ docId: `${m.self.product}:${d.docId}`, docName: d.docName }));
  }
}
