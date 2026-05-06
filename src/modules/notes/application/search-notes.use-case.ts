import { Inject, Injectable } from '@nestjs/common';
import {
  FilterClause,
  SEARCH_SERVICE,
  SearchHit,
  SearchService,
} from '@/modules/search';
import {
  MANIFEST_READER,
  ManifestReader,
  PRODUCT_CATALOG_READER,
  ProductCatalogReader,
} from '@/shared/contracts';
import { isNoteType } from '../domain/value-objects/note-type';

export interface SearchNotesInput {
  query: string;
  noteType?: string;             // filter by note_type (must be a valid NOTE_TYPES entry)
  includeSuperseded?: boolean;   // default: exclude superseded notes
  limit: number;
  similarity: number;
}

export interface SearchNotesResult {
  hits: SearchHit[];
}

export class NotesSearchManifestRequiredError extends Error {
  constructor(p: string) {
    super(`No manifest found at ${p}. Run \`lore init\` first.`);
    this.name = 'NotesSearchManifestRequiredError';
  }
}

// Notes search uses the same metadata_condition shape as regular search but
// always pins doc_type=note plus optional note_type/note_status filters. v1
// runs a single retrieval call across the user product's dataset (no tier
// walk) — simpler than full search, and notes are usually lower-volume.
@Injectable()
export class SearchNotesUseCase {
  constructor(
    @Inject(MANIFEST_READER) private readonly manifest: ManifestReader,
    @Inject(PRODUCT_CATALOG_READER) private readonly catalogs: ProductCatalogReader,
    @Inject(SEARCH_SERVICE) private readonly search: SearchService,
  ) {}

  async execute(input: SearchNotesInput): Promise<SearchNotesResult> {
    const m = this.manifest.readData();
    if (!m) throw new NotesSearchManifestRequiredError(this.manifest.path());

    const product = await this.catalogs.getByProductSlug(m.self.product);
    if (!product) {
      throw new Error(
        `Manifest declares product="${m.self.product}" but no dataset has a matching _lorebook-config.json.`,
      );
    }

    const clauses: FilterClause[] = [
      { key: 'doc_type', op: 'eq', value: 'note' },
      { key: 'product', op: 'eq', value: m.self.product },
    ];
    if (input.noteType) {
      if (!isNoteType(input.noteType)) {
        throw new Error(`Invalid --type "${input.noteType}".`);
      }
      clauses.push({ key: 'note_type', op: 'eq', value: input.noteType });
    }
    if (!input.includeSuperseded) {
      clauses.push({ key: 'note_status', op: 'eq', value: 'active' });
    }

    const hits = await this.search.retrieve({
      question: input.query,
      datasetIds: [product.datasetId],
      filter: { logic: 'and', clauses },
      topK: input.limit,
      similarityThreshold: input.similarity,
    });
    // The retrieval doesn't carry tier info — this is a single-tier query.
    // SearchHit's `tier` field is set to 'repo' as a placeholder; presenters
    // should not surface it for note searches.
    const out: SearchHit[] = hits.map((h) => ({
      tier: 'repo',
      docId: `${m.self.product}:${h.docId}`,
      docName: h.docName,
      snippet: h.snippet,
      similarity: h.similarity,
    }));
    return { hits: out };
  }
}
