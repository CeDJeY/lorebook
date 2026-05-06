import { Module } from '@nestjs/common';
import { RagflowDatasetRepository } from './adapters/dataset.repository';
import { RagflowDocumentInventory } from './adapters/document-inventory.repository';
import { RagflowDocumentMetaFieldsWriter } from './adapters/document-meta-fields-writer.repository';
import { LlmDocumentClassifier } from './adapters/llm-document-classifier';
import { RagflowProductCatalogRepository } from './adapters/product-catalog.repository';
import { RagflowProductCreator } from './adapters/product-creator.repository';
import { RagflowPublishedNoteRepository } from './adapters/published-note.repository';
import { RagflowChatCompletionsClient } from './adapters/ragflow-chat-completions.client';
import { RagflowSearchService } from './adapters/search.service';
import { RagflowClient } from './ragflow.client';

// Provides the RAGFlow client and every adapter that wraps it. Modules consume
// adapters (or the bound port tokens, defined in their own `<feature>.module.ts`)
// — never the bare `RagflowClient`, which is enforced by validate-isolation.sh.
//
// `RagflowChatCompletionsClient` is the only LLM client Lorebook uses — it
// routes through RAGFlow's chats_openai passthrough so we reuse whatever LLM
// the user configured in RAGFlow's UI. There is no external/OpenAI fallback.
@Module({
  providers: [
    RagflowClient,
    RagflowDatasetRepository,
    RagflowProductCatalogRepository,
    RagflowProductCreator,
    RagflowSearchService,
    RagflowDocumentInventory,
    RagflowPublishedNoteRepository,
    RagflowDocumentMetaFieldsWriter,
    RagflowChatCompletionsClient,
    LlmDocumentClassifier,
  ],
  exports: [
    RagflowDatasetRepository,
    RagflowProductCatalogRepository,
    RagflowProductCreator,
    RagflowSearchService,
    RagflowDocumentInventory,
    RagflowPublishedNoteRepository,
    RagflowDocumentMetaFieldsWriter,
    RagflowChatCompletionsClient,
    LlmDocumentClassifier,
  ],
})
export class RagflowModule {}
