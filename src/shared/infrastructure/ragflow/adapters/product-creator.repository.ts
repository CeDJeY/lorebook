import { Injectable } from '@nestjs/common';
import type {
  CreateProductInput,
  CreateProductResult,
  ProductCreator,
} from '@/modules/dataset-setup';
import { RagflowApiError, RagflowClient } from '../ragflow.client';

const CATALOG_FILENAME = '_lorebook-config.json';

// Lorebook-recommended parser_config for new datasets. Per the user's stance
// (Day 8, post-publish hardening): RAPTOR off, GraphRAG off, parent-child on.
// metadata schema is intentionally NOT set here — v0.25.0 rejects
// `parser_config.metadata` on both POST and PUT (verified live; SPEC §3.4).
// `lore setup-product` prints the schema diff at the end of its run so the
// user applies it manually in the RAGFlow UI.
function lorebookParserConfig(): Record<string, unknown> {
  return {
    chunk_token_num: 512,
    raptor: { use_raptor: false },
    graphrag: { use_graphrag: false },
    parent_child: { use_parent_child: true },
    layout_recognize: 'DeepDOC',
    auto_keywords: 0,
    auto_questions: 0,
  };
}

const DEFAULT_DOC_TYPES = [
  'spec',
  'architecture',
  'api-reference',
  'runbook',
  'guide',
  'adr',
  'onboarding',
  'note',
  'other',
];

@Injectable()
export class RagflowProductCreator implements ProductCreator {
  constructor(private readonly client: RagflowClient) {}

  listEmbeddingModels(): Promise<string[]> {
    return this.client.listMyEmbeddingModels();
  }

  async createProductDataset(input: CreateProductInput): Promise<CreateProductResult> {
    // 1. Create the dataset.
    const dataset = await this.client.createDataset({
      name: input.slug,
      description: input.description,
      embeddingModel: input.embeddingModel,
      parserConfig: lorebookParserConfig(),
    });

    // 2. Build the seed catalog and upload as `_lorebook-config.json`.
    const catalog = {
      product: input.slug,
      projects: [input.initialProject],
      repositories: { [input.initialProject]: [input.initialRepository] },
      doc_types: input.docTypes ?? DEFAULT_DOC_TYPES,
    };
    const content = `${JSON.stringify(catalog, null, 2)}\n`;

    let configDocId: string;
    try {
      const doc = await this.client.uploadDocument(dataset.id, CATALOG_FILENAME, content);
      configDocId = doc.id;
    } catch (err) {
      // Upload failed but dataset was created. Surface the partial state so
      // the caller can clean up via the RAGFlow UI (delete the dataset, or
      // upload _lorebook-config.json manually).
      const cause = err instanceof Error ? err.message : String(err);
      throw new RagflowApiError(
        `Dataset "${input.slug}" was created (id=${dataset.id}) but uploading _lorebook-config.json failed: ${cause}. ` +
          `Either upload the config manually in the RAGFlow UI, or delete the empty dataset and retry.`,
        0,
        null,
        '/api/v1/datasets/{id}/documents',
      );
    }

    return { datasetId: dataset.id, datasetName: dataset.name, configDocId };
  }
}
