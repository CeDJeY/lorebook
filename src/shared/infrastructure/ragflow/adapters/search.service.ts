import { Injectable } from '@nestjs/common';
import type { BackendHit, MetadataFilter, SearchService } from '@/modules/search';
import { RagflowClient } from '../ragflow.client';
import { compileFilter } from './filter-compiler';

@Injectable()
export class RagflowSearchService implements SearchService {
  constructor(private readonly client: RagflowClient) {}

  async retrieve(args: {
    question: string;
    datasetIds: string[];
    filter?: MetadataFilter;
    topK?: number;
    similarityThreshold?: number;
  }): Promise<BackendHit[]> {
    const result = await this.client.retrieve({
      question: args.question,
      datasetIds: args.datasetIds,
      metadataCondition: args.filter ? compileFilter(args.filter) : undefined,
      topK: args.topK,
      similarityThreshold: args.similarityThreshold,
    });
    return result.chunks.map((c) => ({
      docId: c.document_id ?? '',
      docName: c.document_keyword ?? c.docnm_kwd ?? '(unknown)',
      snippet: c.content_with_weight ?? '',
      similarity: c.similarity ?? 0,
    }));
  }

  async listDocuments(args: {
    datasetIds: string[];
    filter?: MetadataFilter;
    limit?: number;
  }): Promise<BackendHit[]> {
    // For list, fan out across datasets — RAGFlow's GET /documents takes one dataset id.
    const out: BackendHit[] = [];
    for (const datasetId of args.datasetIds) {
      // v0.25.0 GET /documents accepts metadata_condition as a JSON-encoded query
      // string param. v1 list is intentionally simple — no filter passed (the
      // tier-filtered list gets dedup'd from a retrieval call instead). Honored
      // only for backend completeness; v1 callers always pass no filter here.
      const docs = await this.client.listDocuments(datasetId, { pageSize: args.limit ?? 50 });
      for (const d of docs) {
        out.push({ docId: d.id, docName: d.name, snippet: '', similarity: 0 });
      }
      if (args.limit && out.length >= args.limit) break;
    }
    return out.slice(0, args.limit);
  }

  downloadDocument(datasetId: string, documentId: string): Promise<string> {
    return this.client.downloadDocumentText(datasetId, documentId);
  }
}
