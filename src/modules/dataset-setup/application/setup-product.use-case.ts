import { Inject, Injectable } from '@nestjs/common';
import { PRODUCT_CATALOG_READER, ProductCatalogReader } from '@/shared/contracts';
import { assertSlug } from '../domain/slug';
import {
  CreateProductInput,
  CreateProductResult,
  PRODUCT_CREATOR,
  ProductCreator,
} from '../domain/ports/product-creator.port';

export class ProductSlugTakenError extends Error {
  constructor(slug: string, datasetName: string) {
    super(
      `Product "${slug}" is already in use by dataset "${datasetName}". Pick a different slug.`,
    );
    this.name = 'ProductSlugTakenError';
  }
}

@Injectable()
export class SetupProductUseCase {
  constructor(
    @Inject(PRODUCT_CREATOR) private readonly creator: ProductCreator,
    @Inject(PRODUCT_CATALOG_READER) private readonly catalogs: ProductCatalogReader,
  ) {}

  listEmbeddingModels(): Promise<string[]> {
    return this.creator.listEmbeddingModels();
  }

  async assertSlugAvailable(slug: string): Promise<void> {
    assertSlug(slug, 'product');
    const existing = await this.catalogs.getByProductSlug(slug);
    if (existing) throw new ProductSlugTakenError(slug, existing.datasetName);
  }

  // Used by `lore setup-product` to decide between create-mode (slug is new)
  // and verify-mode (slug already exists). Validates the slug format up front
  // — `InvalidSlugError` short-circuits before any API call.
  async findExistingProduct(
    slug: string,
  ): Promise<{ datasetId: string; datasetName: string } | null> {
    assertSlug(slug, 'product');
    const existing = await this.catalogs.getByProductSlug(slug);
    if (!existing) return null;
    return { datasetId: existing.datasetId, datasetName: existing.datasetName };
  }

  async execute(input: CreateProductInput): Promise<CreateProductResult> {
    assertSlug(input.slug, 'product');
    assertSlug(input.initialProject, 'project');
    assertSlug(input.initialRepository, 'repository');

    // Re-check duplicates here (the command checks earlier, but the catalog
    // could change between prompt and confirm).
    const existing = await this.catalogs.getByProductSlug(input.slug);
    if (existing) throw new ProductSlugTakenError(input.slug, existing.datasetName);

    return this.creator.createProductDataset(input);
  }
}
