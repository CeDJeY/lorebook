import { ManifestReader, ProductCatalogReader, RepoManifestData } from '@/shared/contracts';
import { AuditUseCase } from './audit.use-case';
import { DocumentInventory, InventoryDocument } from '../domain/ports/document-inventory.port';

// Regression test for the catalog-file filter: `lore audit` should not flag
// `_lorebook-config.json` (Lorebook's own catalog file) as untagged. The
// filter has to be in AuditUseCase, not just BulkTagUseCase, otherwise the
// audit and tag commands disagree on what counts as a user document.

function manifestReader(present = true): ManifestReader {
  return {
    path: () => '/fake/.lorebook/manifest.json',
    exists: () => present,
    readData: (): RepoManifestData | null =>
      present
        ? {
            self: { product: 'sw', project: 'sw', repository: 'sw-api' },
            defaultScope: 'repo',
            autoBroaden: true,
          }
        : null,
  };
}

function productCatalog(): ProductCatalogReader {
  return {
    listProducts: async () => [],
    getByProductSlug: async (slug) =>
      slug === 'sw'
        ? {
            datasetId: 'ds-1',
            datasetName: 'sw',
            catalog: { product: 'sw', projects: ['sw'], repositories: { sw: ['sw-api'] } },
          }
        : null,
  };
}

function inventoryWith(docs: InventoryDocument[]): DocumentInventory {
  return { listAll: async () => docs };
}

describe('AuditUseCase.execute — catalog filter', () => {
  it('does NOT flag `_lorebook-config.json` even when its meta_fields are empty', async () => {
    const docs: InventoryDocument[] = [
      // Lorebook's own catalog — should be filtered out before inspection.
      { id: 'cfg-1', name: '_lorebook-config.json', metaFields: {} },
      // A real user doc that IS untagged — should be flagged.
      { id: 'user-1', name: 'overview.md', metaFields: {} },
    ];

    const useCase = new AuditUseCase(
      manifestReader(),
      productCatalog(),
      inventoryWith(docs),
    );
    const report = await useCase.execute();

    // totalDocs reflects post-filter count (only the user doc).
    expect(report.totalDocs).toBe(1);
    // Catalog file produces zero issues — it's invisible to audit.
    expect(report.issues.find((i) => i.docName === '_lorebook-config.json')).toBeUndefined();
    // The real user doc is flagged.
    expect(report.issues.some((i) => i.docName === 'overview.md')).toBe(true);
  });

  it('returns no issues when only the catalog file exists', async () => {
    const docs: InventoryDocument[] = [
      { id: 'cfg-1', name: '_lorebook-config.json', metaFields: {} },
    ];
    const useCase = new AuditUseCase(
      manifestReader(),
      productCatalog(),
      inventoryWith(docs),
    );
    const report = await useCase.execute();

    expect(report.totalDocs).toBe(0);
    expect(report.issues).toEqual([]);
  });

  // Regression: notes uploaded by `lore notes review → keep` use a stable
  // filename pattern (SPEC §9.5) and have `meta_fields.doc_type === 'note'`.
  // Both `lore audit` and `lore tag` need to skip them — they're managed via
  // `lore notes`, not the generic tag flow.
  it('skips Lorebook notes by filename even when meta_fields are empty', async () => {
    const docs: InventoryDocument[] = [
      // Properly-tagged note — should be skipped (via doc_type or filename).
      {
        id: 'note-1',
        name: 'note__2026-05-04__decision__sw-auth.md',
        metaFields: {
          doc_type: 'note',
          scope_level: 'project',
          product: 'sw',
          project: 'sw',
        },
      },
      // Note whose meta_fields PATCH failed — filename is the only signal.
      // This was the bug: previously it'd surface as untagged.
      {
        id: 'note-2',
        name: 'note__2026-05-04__gotcha__redis-undefined.md',
        metaFields: {},
      },
      // A real user doc that IS untagged — should still be flagged.
      { id: 'user-1', name: 'overview.md', metaFields: {} },
    ];

    const useCase = new AuditUseCase(
      manifestReader(),
      productCatalog(),
      inventoryWith(docs),
    );
    const report = await useCase.execute();

    expect(report.totalDocs).toBe(1);
    expect(report.issues).toHaveLength(1);
    expect(report.issues[0]?.docName).toBe('overview.md');
  });
});
