import { Injectable } from '@nestjs/common';
import type {
  DocumentMetaFieldsWriter,
  SetMetaFieldsInput,
  SetMetaFieldsResult,
} from '@/modules/audit';
import { RagflowClient } from '../ragflow.client';

@Injectable()
export class RagflowDocumentMetaFieldsWriter implements DocumentMetaFieldsWriter {
  constructor(private readonly client: RagflowClient) {}

  async setMetaFields(input: SetMetaFieldsInput): Promise<SetMetaFieldsResult> {
    // RAGFlow's PATCH replaces `meta_fields` wholesale (not a merge), so we
    // do the merge in code. Same pattern as RagflowPublishedNoteRepository.
    //
    // The pre-write GET is also our chance to cheaply read chunk_count — we
    // need it to decide whether to trigger indexing as a side effect.
    const existing = await this.client.getDocumentById(input.datasetId, input.documentId);
    const current = (existing?.meta_fields as Record<string, unknown> | undefined) ?? {};
    const merged = { ...current, ...input.patch };
    await this.client.patchDocument(input.datasetId, input.documentId, { meta_fields: merged });

    if (input.triggerIndexIfUnparsed && needsIndexing(existing)) {
      await this.client.parseDocuments(input.datasetId, [input.documentId]);
      return { indexTriggered: true };
    }
    return { indexTriggered: false };
  }
}

// Decide if a doc needs parsing. Two cheap signals from the GET:
//   - chunk_count > 0 means parsing has produced chunks at some point.
//   - run === 'RUNNING' means a parse is already in flight; don't kick another.
// If we couldn't fetch the doc at all (existing is null), be conservative and
// skip — better to miss an index trigger than to fire one against a phantom doc.
function needsIndexing(existing: { chunk_count?: number; run?: string | null } | null): boolean {
  if (!existing) return false;
  if ((existing.chunk_count ?? 0) > 0) return false;
  if (existing.run === 'RUNNING') return false;
  return true;
}
