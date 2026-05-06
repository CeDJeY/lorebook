import { Inject, Injectable } from '@nestjs/common';
import {
  MANIFEST_READER,
  ManifestReader,
  PRODUCT_CATALOG_READER,
  ProductCatalogReader,
} from '@/shared/contracts';
import { ScopeLevel, isScopeLevel } from '@/shared/domain';
import { AuditIssue } from '../domain/entities/audit-issue';
import {
  DOCUMENT_INVENTORY,
  DocumentInventory,
  InventoryDocument,
} from '../domain/ports/document-inventory.port';

export interface AuditReport {
  productSlug: string;
  datasetId: string;
  datasetName: string;
  totalDocs: number;
  issues: AuditIssue[];
}

export class AuditNoManifestError extends Error {
  constructor(path: string) {
    super(`No manifest found at ${path}. Run \`lore init\` first.`);
    this.name = 'AuditNoManifestError';
  }
}

const REQUIRED_BY_SCOPE: Record<ScopeLevel, string[]> = {
  repo: ['product', 'project', 'repository'],
  project: ['product', 'project'],
  product: ['product'],
  global: [],
};

@Injectable()
export class AuditUseCase {
  constructor(
    @Inject(MANIFEST_READER) private readonly manifest: ManifestReader,
    @Inject(PRODUCT_CATALOG_READER) private readonly catalogs: ProductCatalogReader,
    @Inject(DOCUMENT_INVENTORY) private readonly docs: DocumentInventory,
  ) {}

  async execute(): Promise<AuditReport> {
    const m = this.manifest.readData();
    if (!m) throw new AuditNoManifestError(this.manifest.path());

    const product = await this.catalogs.getByProductSlug(m.self.product);
    if (!product) {
      throw new Error(
        `Manifest declares product="${m.self.product}" but no dataset has a matching _lorebook-config.json.`,
      );
    }

    // Filter to "user content only" — same definition as BulkTagUseCase.discover()
    // so `lore audit` and `lore tag` agree on what's auditable / taggable.
    // Excluded:
    //   - `_lorebook-config.json` (Lorebook's catalog, metadata about metadata).
    //   - Lorebook notes (managed via `lore notes`, not `lore tag` — wrong fix path
    //     if audit pointed the user at them).
    const allDocs = await this.docs.listAll(product.datasetId);
    const docs = allDocs.filter((d) => !isLorebookManaged(d));
    const issues: AuditIssue[] = [];
    for (const d of docs) {
      issues.push(...inspect(d, m.self.product));
    }

    return {
      productSlug: m.self.product,
      datasetId: product.datasetId,
      datasetName: product.datasetName,
      totalDocs: docs.length,
      issues,
    };
  }
}

// Filename pattern for Lorebook-authored notes. SPEC §9.5:
//   note__<YYYY-MM-DD>__<note_type>__<short-slug>.md
// Mirrored in BulkTagUseCase so audit and tag agree on what's a note. Either
// signal (filename or `meta_fields.doc_type === 'note'`) is sufficient — covers
// properly-tagged, partially-tagged, and failed-upload notes alike.
const NOTE_FILENAME_RE = /^note__\d{4}-\d{2}-\d{2}__/;

// Exported so tests can assert the same filter logic both commands rely on.
export function isLorebookManaged(d: InventoryDocument): boolean {
  if (d.name === '_lorebook-config.json') return true;
  if (NOTE_FILENAME_RE.test(d.name)) return true;
  if (d.metaFields.doc_type === 'note') return true;
  return false;
}

// Exported for direct unit testing — the pure validation logic is independent
// of any port and easier to exercise in isolation.
export function inspect(doc: InventoryDocument, productSlug: string): AuditIssue[] {
  const issues: AuditIssue[] = [];
  const docId = `${productSlug}:${doc.id}`;
  const meta = doc.metaFields;

  if (Object.keys(meta).length === 0) {
    issues.push(
      new AuditIssue(
        'no-metadata-set',
        docId,
        doc.name,
        'no meta_fields set — open the document in the RAGFlow UI and add the required fields',
      ),
    );
    return issues;
  }

  const scope = meta.scope_level;
  if (typeof scope !== 'string' || scope.length === 0) {
    issues.push(
      new AuditIssue(
        'missing-scope-level',
        docId,
        doc.name,
        'meta_fields.scope_level is required on every document',
      ),
    );
    return issues;
  }
  if (!isScopeLevel(scope)) {
    issues.push(
      new AuditIssue(
        'invalid-scope-level',
        docId,
        doc.name,
        `meta_fields.scope_level="${scope}" not in [repo, project, product, global]`,
      ),
    );
    return issues;
  }

  // SPEC §3.1 — `doc_type` is required on every document, regardless of scope_level.
  // Lorebook leans on it for the regular-doc filter (doc_type != note) and the
  // notes search (doc_type = note); a missing value silently breaks both.
  if (typeof meta.doc_type !== 'string' || meta.doc_type.length === 0) {
    issues.push(
      new AuditIssue(
        'missing-required-field',
        docId,
        doc.name,
        'meta_fields.doc_type is required on every document (SPEC §3.1)',
      ),
    );
  }

  for (const field of REQUIRED_BY_SCOPE[scope]) {
    const value = meta[field];
    if (typeof value !== 'string' || value.length === 0) {
      issues.push(
        new AuditIssue(
          'missing-required-field',
          docId,
          doc.name,
          `meta_fields.${field} is required when scope_level=${scope}`,
        ),
      );
    }
  }

  return issues;
}
