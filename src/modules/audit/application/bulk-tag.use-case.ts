import { Inject, Injectable } from '@nestjs/common';
import {
  MANIFEST_READER,
  ManifestReader,
  PRODUCT_CATALOG_READER,
  ProductCatalogReader,
} from '@/shared/contracts';
import { ScopeLevel } from '@/shared/domain';
import { Classification, DOCUMENT_CLASSIFIER, DocumentClassifier } from '../domain/ports/document-classifier.port';
import { isLorebookManaged } from './audit.use-case';
import {
  DOCUMENT_META_FIELDS_WRITER,
  DocumentMetaFieldsWriter,
} from '../domain/ports/document-meta-fields-writer.port';
import {
  DOCUMENT_INVENTORY,
  DocumentInventory,
} from '../domain/ports/document-inventory.port';

// A doc that needs tagging — a slim view tailored for the interactive flow.
export interface UntaggedDocument {
  id: string;
  name: string;
  // What the doc currently has set (for showing context to the user).
  // Empty object when no meta is set at all.
  currentMeta: Record<string, unknown>;
  // Lightweight reason it was flagged. Drives the action menu in `lore tag`:
  // `missing-doc-type-only` triggers the "incomplete" branch (suggest /
  // manual / clear-and-restart) since the user has likely already done a
  // batch-set of scope_level + product but couldn't batch a per-doc value
  // for doc_type.
  reason:
    | 'no-meta'
    | 'missing-scope-level'
    | 'invalid-scope-level'
    | 'missing-required-field'
    | 'missing-doc-type-only';
}

// What the user has decided for one doc.
export interface TagPlan {
  documentId: string;
  filename: string;
  scopeLevel: ScopeLevel;
  docType: string;
}

export interface RepoIdentity {
  product: string;
  project: string;
  repository: string;
  datasetId: string;
}

export class BulkTagNoManifestError extends Error {
  constructor(p: string) {
    super(`No manifest found at ${p}. Run \`lore init\` first.`);
    this.name = 'BulkTagNoManifestError';
  }
}

const REQUIRED_BY_SCOPE: Record<ScopeLevel, string[]> = {
  repo: ['product', 'project', 'repository'],
  project: ['product', 'project'],
  product: ['product'],
  global: [],
};

@Injectable()
export class BulkTagUseCase {
  constructor(
    @Inject(MANIFEST_READER) private readonly manifest: ManifestReader,
    @Inject(PRODUCT_CATALOG_READER) private readonly catalogs: ProductCatalogReader,
    @Inject(DOCUMENT_INVENTORY) private readonly docs: DocumentInventory,
    @Inject(DOCUMENT_META_FIELDS_WRITER) private readonly writer: DocumentMetaFieldsWriter,
    @Inject(DOCUMENT_CLASSIFIER) private readonly classifier: DocumentClassifier,
  ) {}

  // Resolve the user's identity from the manifest + product catalog. Throws
  // if either is missing — callers (the command) surface a friendly hint.
  async resolveIdentity(): Promise<RepoIdentity> {
    const m = this.manifest.readData();
    if (!m) throw new BulkTagNoManifestError(this.manifest.path());
    const product = await this.catalogs.getByProductSlug(m.self.product);
    if (!product) {
      throw new Error(
        `Manifest declares product="${m.self.product}" but no dataset has a matching _lorebook-config.json.`,
      );
    }
    return {
      product: m.self.product,
      project: m.self.project,
      repository: m.self.repository,
      datasetId: product.datasetId,
    };
  }

  // Lists documents that need tagging — same definition as `lore audit`.
  // Lorebook-managed docs (catalog file + notes) are excluded via the shared
  // `isLorebookManaged` helper; see audit.use-case.ts for what counts.
  async discover(datasetId: string): Promise<UntaggedDocument[]> {
    const all = await this.docs.listAll(datasetId);
    const out: UntaggedDocument[] = [];
    for (const d of all) {
      if (isLorebookManaged(d)) continue;
      const reason = classifyUntaggedReason(d.metaFields);
      if (reason === null) continue;
      out.push({ id: d.id, name: d.name, currentMeta: d.metaFields, reason });
    }
    return out;
  }

  classifierAvailable(): boolean {
    return this.classifier.isAvailable();
  }

  classify(args: {
    datasetId: string;
    documentId: string;
    filename: string;
  }): Promise<Classification | null> {
    return this.classifier.classify({
      datasetId: args.datasetId,
      documentId: args.documentId,
      filename: args.filename,
    });
  }

  // Apply a single tag plan. Builds the meta_fields patch from the manifest +
  // user choice, then merges into the doc's existing meta (preserving any
  // auto-generated fields). Triggers RAGFlow's parse/chunk/embed pipeline as
  // a side effect when the doc isn't indexed yet — without that, a tagged
  // doc with chunk_count=0 is invisible to retrieval and the user gets a
  // confusing "tagged but un-searchable" state.
  async apply(plan: TagPlan, identity: RepoIdentity): Promise<{ indexTriggered: boolean }> {
    const patch = buildPatch(plan, identity);
    return this.writer.setMetaFields({
      datasetId: identity.datasetId,
      documentId: plan.documentId,
      patch,
      triggerIndexIfUnparsed: true,
    });
  }

  // Variant of apply() for the "incomplete" branch (`missing-doc-type-only`).
  // RAGFlow PATCH replaces meta_fields wholesale (CLAUDE.md), so we merge the
  // existing meta with the new doc_type and submit the union. Preserves any
  // custom fields the user batched in (e.g. `domain_area`) that buildPatch()
  // would otherwise wipe.
  async applyPreservingMeta(args: {
    documentId: string;
    filename: string;
    docType: string;
    currentMeta: Record<string, unknown>;
    identity: RepoIdentity;
  }): Promise<{ indexTriggered: boolean }> {
    const patch = { ...args.currentMeta, doc_type: args.docType };
    return this.writer.setMetaFields({
      datasetId: args.identity.datasetId,
      documentId: args.documentId,
      patch,
      triggerIndexIfUnparsed: true,
    });
  }
}

// ---------- pure helpers ----------

// Returns the reason a doc needs tagging, or null when it's fully tagged.
// Exported for direct unit testing (mirrors how `inspect` is exported from
// audit.use-case.ts). The order of checks matches the precedence the UI relies
// on: `no-meta` > `missing-scope-level` > `invalid-scope-level` >
// `missing-required-field` > `missing-doc-type-only`.
export function classifyUntaggedReason(
  meta: Record<string, unknown>,
): UntaggedDocument['reason'] | null {
  if (Object.keys(meta).length === 0) return 'no-meta';

  const scope = meta.scope_level;
  if (typeof scope !== 'string' || scope.length === 0) return 'missing-scope-level';
  if (scope !== 'repo' && scope !== 'project' && scope !== 'product' && scope !== 'global') {
    return 'invalid-scope-level';
  }

  const hierarchyComplete = REQUIRED_BY_SCOPE[scope as ScopeLevel].every((f) => {
    const v = meta[f];
    return typeof v === 'string' && v.length > 0;
  });
  if (!hierarchyComplete) return 'missing-required-field';

  const docTypeMissing = typeof meta.doc_type !== 'string' || meta.doc_type.length === 0;
  if (docTypeMissing) return 'missing-doc-type-only';

  return null;
}

// SPEC §3.1 / §3.2 — the canonical fields Lorebook reads on every search.
// We don't write `topics` or note-only fields here — those belong to notes.
function buildPatch(plan: TagPlan, id: RepoIdentity): Record<string, unknown> {
  const patch: Record<string, unknown> = {
    scope_level: plan.scopeLevel,
    product: id.product,
    doc_type: plan.docType,
  };
  if (plan.scopeLevel === 'repo' || plan.scopeLevel === 'project') {
    patch.project = id.project;
  }
  if (plan.scopeLevel === 'repo') {
    patch.repository = id.repository;
  }
  return patch;
}
