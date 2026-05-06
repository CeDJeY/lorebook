import { Inject, Injectable } from '@nestjs/common';
import { PRODUCT_CATALOG_READER, ProductCatalogReader } from '@/shared/contracts';
import { DocId } from '@/shared/domain';
import {
  PUBLISHED_NOTE_REPOSITORY,
  PublishedNoteRepository,
} from '../domain/ports/published-note.repository.port';

export class SupersedeProductNotFoundError extends Error {
  constructor(slug: string) {
    super(`Product "${slug}" is not visible.`);
    this.name = 'SupersedeProductNotFoundError';
  }
}

export class SupersedeMismatchedProductsError extends Error {
  constructor() {
    super('Old and new note must belong to the same product.');
    this.name = 'SupersedeMismatchedProductsError';
  }
}

@Injectable()
export class SupersedeNoteUseCase {
  constructor(
    @Inject(PRODUCT_CATALOG_READER) private readonly catalogs: ProductCatalogReader,
    @Inject(PUBLISHED_NOTE_REPOSITORY) private readonly published: PublishedNoteRepository,
  ) {}

  async execute(oldRaw: string, newRaw: string): Promise<{ oldId: DocId; newId: DocId; datasetId: string }> {
    const oldId = DocId.parse(oldRaw);
    const newId = DocId.parse(newRaw);
    if (oldId.product !== newId.product) throw new SupersedeMismatchedProductsError();

    const product = await this.catalogs.getByProductSlug(oldId.product);
    if (!product) throw new SupersedeProductNotFoundError(oldId.product);

    await this.published.updateMetadata(product.datasetId, oldId.raw, {
      note_status: 'superseded',
      superseded_by: newId.toString(),
    });
    return { oldId, newId, datasetId: product.datasetId };
  }
}
