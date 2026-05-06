import { Inject, Injectable } from '@nestjs/common';
import {
  MANIFEST_READER,
  ManifestReader,
  PRODUCT_CATALOG_READER,
  ProductCatalogEntry,
  ProductCatalogReader,
} from '@/shared/contracts';
import { InternalTier, UserScope } from '@/shared/domain';
import { SearchHit } from '../domain/entities/search-hit';
import { SEARCH_SERVICE, SearchService } from '../domain/ports/search.service.port';
import { DocTypeMode, TierFilter, translate } from '../domain/tier-translator';

export interface SearchInput {
  query: string;
  scope: UserScope;
  exact: boolean;
  autoBroaden: boolean;
  limit: number;
  similarity: number;
  docTypeMode?: DocTypeMode; // defaults to 'regular' (or 'notes' if scope === 'notes')
}

export interface SearchResult {
  results: SearchHit[];
  tiersWalked: InternalTier[];
  tiersSkippedEmpty: InternalTier[];
  stoppedAtTier: InternalTier | null;
}

export class ManifestRequiredError extends Error {
  constructor(manifestPath: string) {
    super(
      `No manifest found at ${manifestPath}. Run \`lore init\` to create one before searching.`,
    );
    this.name = 'ManifestRequiredError';
  }
}

@Injectable()
export class SearchUseCase {
  constructor(
    @Inject(MANIFEST_READER) private readonly manifest: ManifestReader,
    @Inject(PRODUCT_CATALOG_READER) private readonly catalogs: ProductCatalogReader,
    @Inject(SEARCH_SERVICE) private readonly search: SearchService,
  ) {}

  async execute(input: SearchInput): Promise<SearchResult> {
    const m = this.manifest.readData();
    if (!m) throw new ManifestRequiredError(this.manifest.path());

    const docTypeMode: DocTypeMode = input.docTypeMode ?? (input.scope === 'notes' ? 'notes' : 'regular');
    const tierFilters = translate({
      self: m.self,
      scope: input.scope,
      exact: input.exact,
      autoBroaden: input.autoBroaden,
      docTypeMode,
    });

    // One catalog read covers both "find my product's dataset" and "list all
    // Lorebook-aware datasets for tier 6." Datasets without a `_lorebook-config.json`
    // can't have product-scoped docs anyway (no product slug to filter by).
    const allProducts = await this.catalogs.listProducts();
    const myProduct = allProducts.find((p) => p.catalog.product === m.self.product);
    if (!myProduct) {
      throw new Error(
        `Manifest declares product="${m.self.product}" but no dataset has a matching _lorebook-config.json. ` +
          'Upload one or update the manifest.',
      );
    }

    const walked: InternalTier[] = [];
    const skipped: InternalTier[] = [];
    const collected: SearchHit[] = [];
    let stoppedAtTier: InternalTier | null = null;

    for (const tf of tierFilters) {
      walked.push(tf.tier);
      const hits = await this.queryTier(input, tf, myProduct, allProducts, m.self.product);
      if (hits.length === 0) {
        skipped.push(tf.tier);
        continue;
      }
      collected.push(...hits);
      stoppedAtTier = tf.tier;
      if (input.autoBroaden) break;
    }

    return {
      results: collected.slice(0, input.limit),
      tiersWalked: walked,
      tiersSkippedEmpty: skipped,
      stoppedAtTier,
    };
  }

  private async queryTier(
    input: SearchInput,
    tf: TierFilter,
    myProduct: ProductCatalogEntry,
    allProducts: ProductCatalogEntry[],
    productSlug: string,
  ): Promise<SearchHit[]> {
    // Tier 6 (global) is the only one that crosses datasets. All others are
    // pinned to the user's product via metadata_condition AND the dataset id.
    const datasetIds = tf.tier === 'global' ? allProducts.map((p) => p.datasetId) : [myProduct.datasetId];
    const backendHits = await this.search.retrieve({
      question: input.query,
      datasetIds,
      filter: tf.filter,
      topK: input.limit,
      similarityThreshold: input.similarity,
    });
    return backendHits.map(
      (h) => new SearchHit(tf.tier, `${productSlug}:${h.docId}`, h.docName, h.snippet, h.similarity),
    );
  }
}
