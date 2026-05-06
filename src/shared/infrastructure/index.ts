/**
 * Public surface of `@/shared/infrastructure`.
 *
 * The bare RagflowClient is intentionally NOT re-exported. Feature modules
 * consume RAGFlow only through *adapter classes* (which implement
 * module-owned ports) — they must never import the raw client.
 * `validate-isolation.sh` enforces this.
 */
export * from './config/env-keys';
export * from './config/lorebook.config';
export * from './config/config.module';
export * from './events/event-publisher.module';
export * from './terminal/colors';
export {
  RagflowChatCompletionsClient,
  LlmCallError,
} from './ragflow/adapters/ragflow-chat-completions.client';

// RAGFlow seam: module + adapter classes are exposed so feature modules can
// bind their domain ports (e.g. `{ provide: DATASET_REPOSITORY, useClass: RagflowDatasetRepository }`).
export { RagflowModule } from './ragflow/ragflow.module';
export { RagflowDatasetRepository } from './ragflow/adapters/dataset.repository';
export { RagflowProductCatalogRepository } from './ragflow/adapters/product-catalog.repository';
export { RagflowProductCreator } from './ragflow/adapters/product-creator.repository';
export { RagflowSearchService } from './ragflow/adapters/search.service';
export { RagflowDocumentInventory } from './ragflow/adapters/document-inventory.repository';
export { RagflowPublishedNoteRepository } from './ragflow/adapters/published-note.repository';
export { RagflowDocumentMetaFieldsWriter } from './ragflow/adapters/document-meta-fields-writer.repository';
export { LlmDocumentClassifier } from './ragflow/adapters/llm-document-classifier';
