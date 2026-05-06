// Public surface of the audit module.
//
// Port symbols + types are exported so the RAGFlow adapters under
// shared/infrastructure/ragflow/adapters/ can implement them — same
// backend-isolation seam as other modules (SPEC §11.3).

export { AuditModule } from './audit.module';
export { AuditUseCase } from './application/audit.use-case';
export { BulkTagUseCase } from './application/bulk-tag.use-case';
export {
  DOCUMENT_INVENTORY,
  type DocumentInventory,
  type InventoryDocument,
} from './domain/ports/document-inventory.port';
export {
  DOCUMENT_META_FIELDS_WRITER,
  type DocumentMetaFieldsWriter,
  type SetMetaFieldsInput,
  type SetMetaFieldsResult,
} from './domain/ports/document-meta-fields-writer.port';
export {
  DOCUMENT_CLASSIFIER,
  type DocumentClassifier,
  type ClassifierInput,
  type Classification,
} from './domain/ports/document-classifier.port';
