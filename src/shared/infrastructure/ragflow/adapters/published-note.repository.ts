import { Injectable } from '@nestjs/common';
import type { PublishedNoteRepository } from '@/modules/notes';
import { RagflowClient } from '../ragflow.client';

@Injectable()
export class RagflowPublishedNoteRepository implements PublishedNoteRepository {
  constructor(private readonly client: RagflowClient) {}

  async upload(args: {
    datasetId: string;
    filename: string;
    content: string;
    metaFields: Record<string, unknown>;
  }): Promise<string> {
    const doc = await this.client.uploadDocument(
      args.datasetId,
      args.filename,
      args.content,
      args.metaFields,
    );
    // Kick off RAGFlow's parse/chunk/embed pipeline. Without this the note
    // lives in the dataset but is invisible to retrieval (chunk_count=0).
    // We don't wait for completion — parsing runs async, typically a few
    // seconds for a short note. If the parse trigger itself fails, surface
    // it (the upload succeeded, but the note won't be searchable until
    // someone re-triggers parse via the RAGFlow UI).
    await this.client.parseDocuments(args.datasetId, [doc.id]);
    return doc.id;
  }

  // Read-modify-write — RAGFlow PATCH replaces `meta_fields`, so we merge in
  // memory and write the merged blob back. Existing fields the caller didn't
  // touch (e.g. scope_level, product, project) are preserved.
  async updateMetadata(
    datasetId: string,
    rawDocId: string,
    metaPatch: Record<string, unknown>,
  ): Promise<void> {
    const existing = await this.client.getDocumentById(datasetId, rawDocId);
    const current = (existing?.meta_fields as Record<string, unknown> | undefined) ?? {};
    const merged = { ...current, ...metaPatch };
    await this.client.patchDocument(datasetId, rawDocId, { meta_fields: merged });
  }

  delete(datasetId: string, rawDocId: string): Promise<void> {
    return this.client.deleteDocuments(datasetId, [rawDocId]);
  }
}
