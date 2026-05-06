import { Injectable } from '@nestjs/common';
import {
  ExtendCatalogInput,
  LorebookCatalog,
  LorebookCatalogSchema,
  ProductCatalogEntry,
  ProductCatalogReader,
  ProductCatalogWriter,
} from '@/shared/contracts';
import { RagflowClient } from '../ragflow.client';

const CATALOG_FILENAME = '_lorebook-config.json';

export class DuplicateProductSlugError extends Error {
  constructor(slug: string, datasetNames: string[]) {
    super(
      `Multiple datasets declare product="${slug}": ${datasetNames.join(', ')}. ` +
        'Each Lorebook product maps 1:1 to a dataset (SPEC §2.1). ' +
        'Pick one, change the others’ `_lorebook-config.json` to a different product slug, and re-upload.',
    );
    this.name = 'DuplicateProductSlugError';
  }
}

export class CatalogProductNotFoundError extends Error {
  constructor(slug: string) {
    super(`No Lorebook product with slug="${slug}" found in any visible dataset.`);
    this.name = 'CatalogProductNotFoundError';
  }
}

@Injectable()
export class RagflowProductCatalogRepository implements ProductCatalogReader, ProductCatalogWriter {
  constructor(private readonly client: RagflowClient) {}

  async listProducts(): Promise<ProductCatalogEntry[]> {
    const datasets = await this.client.listDatasets();
    const out: ProductCatalogEntry[] = [];
    // One round-trip per dataset to look for `_lorebook-config.json`. Acceptable
    // for v1 — most accounts have a handful of datasets. Optimize when it bites.
    for (const ds of datasets) {
      const catalog = await this.tryLoadCatalog(ds.id);
      if (catalog) out.push({ datasetId: ds.id, datasetName: ds.name, catalog });
    }
    assertUniqueSlugs(out);
    return out;
  }

  async getByProductSlug(slug: string): Promise<{ datasetId: string; datasetName: string; catalog: LorebookCatalog } | null> {
    const products = await this.listProducts();
    return products.find((p) => p.catalog.product === slug) ?? null;
  }

  async extend(input: ExtendCatalogInput): Promise<LorebookCatalog> {
    // Locate the dataset + the existing config doc.
    const datasets = await this.client.listDatasets();
    let foundDatasetId: string | null = null;
    let foundDocId: string | null = null;
    let current: LorebookCatalog | null = null;

    for (const ds of datasets) {
      const docs = await this.client.listDocuments(ds.id, { keywords: CATALOG_FILENAME });
      const match = docs.find((d) => d.name === CATALOG_FILENAME);
      if (!match) continue;
      const text = await this.client.downloadDocumentText(ds.id, match.id);
      const parsed = LorebookCatalogSchema.safeParse(JSON.parse(text));
      if (!parsed.success || parsed.data.product !== input.productSlug) continue;
      foundDatasetId = ds.id;
      foundDocId = match.id;
      current = parsed.data;
      break;
    }

    if (!current || !foundDatasetId || !foundDocId) {
      throw new CatalogProductNotFoundError(input.productSlug);
    }

    // Apply extensions in-memory. Idempotent — re-running with already-present
    // values is a no-op (returns the same content).
    const next: LorebookCatalog = {
      product: current.product,
      projects: [...current.projects],
      repositories: { ...current.repositories },
      ...(current.doc_types ? { doc_types: [...current.doc_types] } : {}),
    };

    if (input.addProject && !next.projects.includes(input.addProject)) {
      next.projects.push(input.addProject);
    }
    if (input.addRepository) {
      const proj = input.addRepository.project;
      // The project must be valid — either already there or just added.
      if (!next.projects.includes(proj)) {
        throw new Error(
          `Cannot add repository "${input.addRepository.repository}" under project "${proj}": project not in catalog.`,
        );
      }
      const repos = next.repositories[proj] ?? [];
      if (!repos.includes(input.addRepository.repository)) {
        next.repositories[proj] = [...repos, input.addRepository.repository];
      }
    }

    // Short-circuit: if nothing actually changed, skip the destructive re-upload.
    if (JSON.stringify(next) === JSON.stringify(current)) return current;

    // RAGFlow has no in-place content update — delete old + upload new.
    // Order matters: if upload fails after delete, the dataset is left
    // catalog-less (silently invisible to Lorebook). Surface that case.
    const newContent = `${JSON.stringify(next, null, 2)}\n`;
    await this.client.deleteDocuments(foundDatasetId, [foundDocId]);
    try {
      await this.client.uploadDocument(foundDatasetId, CATALOG_FILENAME, newContent);
    } catch (err) {
      const cause = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Catalog re-upload failed after delete for product "${input.productSlug}" (dataset ${foundDatasetId}): ${cause}. ` +
          `The dataset is now without _lorebook-config.json. Re-upload manually via the RAGFlow UI to recover.`,
      );
    }
    return next;
  }

  // Returns null on any miss (no doc, malformed JSON, schema mismatch). Callers
  // treat absence as "this dataset isn't a Lorebook product."
  private async tryLoadCatalog(datasetId: string): Promise<LorebookCatalog | null> {
    const docs = await this.client.listDocuments(datasetId, { keywords: CATALOG_FILENAME });
    const match = docs.find((d) => d.name === CATALOG_FILENAME);
    if (!match) return null;
    let body: unknown;
    try {
      const text = await this.client.downloadDocumentText(datasetId, match.id);
      body = JSON.parse(text);
    } catch {
      return null;
    }
    const parsed = LorebookCatalogSchema.safeParse(body);
    return parsed.success ? parsed.data : null;
  }
}

// SPEC §2.1: Product ↔ dataset is 1:1. Two datasets claiming the same `product`
// slug is a misconfig that would silently break tier filtering and routing.
// Detect early so the user gets a clear message rather than ambiguous results.
function assertUniqueSlugs(entries: ProductCatalogEntry[]): void {
  const bySlug = new Map<string, string[]>();
  for (const e of entries) {
    const list = bySlug.get(e.catalog.product) ?? [];
    list.push(e.datasetName);
    bySlug.set(e.catalog.product, list);
  }
  for (const [slug, datasetNames] of bySlug) {
    if (datasetNames.length > 1) throw new DuplicateProductSlugError(slug, datasetNames);
  }
}
