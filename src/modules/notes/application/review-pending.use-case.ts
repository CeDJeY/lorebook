import { Inject, Injectable } from '@nestjs/common';
import {
  MANIFEST_READER,
  ManifestReader,
  PRODUCT_CATALOG_READER,
  ProductCatalogReader,
} from '@/shared/contracts';
import { NoteFrontmatter } from '../domain/entities/note-frontmatter';
import { PendingNote } from '../domain/entities/pending-note';
import { buildFilename, serializeNote, todayIso } from '../domain/note-serializer';
import {
  PENDING_NOTE_REPOSITORY,
  PendingNoteRepository,
} from '../domain/ports/pending-note.repository.port';
import {
  PUBLISHED_NOTE_REPOSITORY,
  PublishedNoteRepository,
} from '../domain/ports/published-note.repository.port';
import { NotesNoManifestError } from './draft-note.use-case';

// Single review actions. The interactive command orchestrates the loop and
// calls these for each pending note. Keeping each action pure(ish) makes them
// testable without TTY.
@Injectable()
export class ReviewPendingUseCase {
  constructor(
    @Inject(MANIFEST_READER) private readonly manifest: ManifestReader,
    @Inject(PRODUCT_CATALOG_READER) private readonly catalogs: ProductCatalogReader,
    @Inject(PENDING_NOTE_REPOSITORY) private readonly pending: PendingNoteRepository,
    @Inject(PUBLISHED_NOTE_REPOSITORY) private readonly published: PublishedNoteRepository,
  ) {}

  // Uploads the pending note to RAGFlow and removes it from the pending dir.
  // Returns the user-facing doc id `<product-slug>:<raw>`.
  async keep(pending: PendingNote): Promise<string> {
    const m = this.manifest.readData();
    if (!m) throw new NotesNoManifestError(this.manifest.path());

    const product = await this.catalogs.getByProductSlug(pending.note.frontmatter.product);
    if (!product) {
      throw new Error(
        `Note's product "${pending.note.frontmatter.product}" is not visible (no dataset has a matching _lorebook-config.json).`,
      );
    }

    const filename = buildFilename(pending.note.frontmatter.note_type, pending.note.title, todayIso());
    const content = serializeNote(pending.note);
    const metaFields = buildMetaFields(pending.note.frontmatter);
    const rawDocId = await this.published.upload({
      datasetId: product.datasetId,
      filename,
      content,
      metaFields,
    });

    this.pending.remove(pending.filename);
    return `${pending.note.frontmatter.product}:${rawDocId}`;
  }

  drop(pending: PendingNote): void {
    this.pending.remove(pending.filename);
  }
}

// Mirror the note's frontmatter into the per-doc `meta_fields` blob that
// RAGFlow stores. This is the actual contract that drives Lorebook's tier
// filters — the markdown frontmatter is for human/agent readability; the
// `meta_fields` is what gets queried via `metadata_condition`.
function buildMetaFields(fm: NoteFrontmatter): Record<string, unknown> {
  const out: Record<string, unknown> = {
    doc_type: fm.doc_type,
    note_type: fm.note_type,
    note_status: fm.note_status,
    scope_level: fm.scope_level,
    product: fm.product,
  };
  if (fm.project) out.project = fm.project;
  if (fm.repository) out.repository = fm.repository;
  if (fm.topics && fm.topics.length > 0) out.topics = fm.topics;
  if (fm.superseded_by) out.superseded_by = fm.superseded_by;
  return out;
}
