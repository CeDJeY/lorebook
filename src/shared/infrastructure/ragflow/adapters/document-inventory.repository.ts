import { Injectable } from '@nestjs/common';
import type { DocumentInventory, InventoryDocument } from '@/modules/audit';
import { RagflowClient } from '../ragflow.client';

@Injectable()
export class RagflowDocumentInventory implements DocumentInventory {
  constructor(private readonly client: RagflowClient) {}

  // Single-page fetch with a generous page size. v1 datasets are expected
  // to hold dozens to hundreds of docs — pagination across multiple calls
  // lands when a real instance starts hitting the cap.
  async listAll(datasetId: string): Promise<InventoryDocument[]> {
    const docs = await this.client.listDocuments(datasetId, { pageSize: 1000 });
    return docs.map((d) => ({
      id: d.id,
      name: d.name,
      metaFields: (d.meta_fields as Record<string, unknown> | undefined) ?? {},
    }));
  }
}
