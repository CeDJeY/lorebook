import { Module } from '@nestjs/common';
import { PRODUCT_CATALOG_READER } from '@/shared/contracts';
import {
  LlmDocumentClassifier,
  RagflowDocumentInventory,
  RagflowDocumentMetaFieldsWriter,
  RagflowModule,
  RagflowProductCatalogRepository,
} from '@/shared/infrastructure';
import { AuditUseCase } from './application/audit.use-case';
import { BulkTagUseCase } from './application/bulk-tag.use-case';
import { DOCUMENT_CLASSIFIER } from './domain/ports/document-classifier.port';
import { DOCUMENT_INVENTORY } from './domain/ports/document-inventory.port';
import { DOCUMENT_META_FIELDS_WRITER } from './domain/ports/document-meta-fields-writer.port';
import { AuditCommand } from './presentation/commands/audit.command';
import { TagCommand } from './presentation/commands/tag.command';

// Owns:
//   - `lore audit` — flag documents missing required meta_fields per scope_level (SPEC §2.3).
//   - `lore tag`   — interactive companion to fix what audit reports.
@Module({
  imports: [RagflowModule],
  providers: [
    AuditUseCase,
    BulkTagUseCase,
    { provide: DOCUMENT_INVENTORY, useExisting: RagflowDocumentInventory },
    { provide: DOCUMENT_META_FIELDS_WRITER, useExisting: RagflowDocumentMetaFieldsWriter },
    { provide: DOCUMENT_CLASSIFIER, useExisting: LlmDocumentClassifier },
    { provide: PRODUCT_CATALOG_READER, useExisting: RagflowProductCatalogRepository },
    AuditCommand,
    TagCommand,
  ],
  exports: [AuditUseCase, BulkTagUseCase],
})
export class AuditModule {}
