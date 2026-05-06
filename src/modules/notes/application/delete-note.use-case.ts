import { Inject, Injectable } from '@nestjs/common';
import { PRODUCT_CATALOG_READER, ProductCatalogReader } from '@/shared/contracts';
import { DocId } from '@/shared/domain';
import {
  PUBLISHED_NOTE_REPOSITORY,
  PublishedNoteRepository,
} from '../domain/ports/published-note.repository.port';

export class DeleteProductNotFoundError extends Error {
  constructor(slug: string) {
    super(`Product "${slug}" is not visible.`);
    this.name = 'DeleteProductNotFoundError';
  }
}

@Injectable()
export class DeleteNoteUseCase {
  constructor(
    @Inject(PRODUCT_CATALOG_READER) private readonly catalogs: ProductCatalogReader,
    @Inject(PUBLISHED_NOTE_REPOSITORY) private readonly published: PublishedNoteRepository,
  ) {}

  async execute(rawDocId: string): Promise<DocId> {
    const docId = DocId.parse(rawDocId);
    const product = await this.catalogs.getByProductSlug(docId.product);
    if (!product) throw new DeleteProductNotFoundError(docId.product);
    await this.published.delete(product.datasetId, docId.raw);
    return docId;
  }
}
