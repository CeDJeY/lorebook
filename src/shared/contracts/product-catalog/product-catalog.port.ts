import { LorebookCatalog, ProductCatalogEntry } from './lorebook-catalog';

export const PRODUCT_CATALOG_READER = Symbol('ProductCatalogReader');

export interface ProductCatalogReader {
  // Discovers every dataset that has a `_lorebook-config.json`. Used by `lore init`
  // to populate the product picker. Datasets without the file are silently skipped.
  listProducts(): Promise<ProductCatalogEntry[]>;

  // Loads the catalog for one product slug. Returns null if the product slug is
  // not present in any visible dataset, or the dataset has no `_lorebook-config.json`.
  // Used by `lore setup-product`'s verify branch.
  getByProductSlug(slug: string): Promise<{ datasetId: string; datasetName: string; catalog: LorebookCatalog } | null>;
}

export const PRODUCT_CATALOG_WRITER = Symbol('ProductCatalogWriter');

export interface ExtendCatalogInput {
  productSlug: string;
  // Add a new project slug to `projects[]` if it isn't there. No-op if present.
  addProject?: string;
  // Add a new repository slug under `repositories[<project>]` if it isn't there.
  // The project must either already exist or be `addProject` in the same call.
  addRepository?: { project: string; repository: string };
}

export interface ProductCatalogWriter {
  // Atomically extends a product's `_lorebook-config.json`. Implementation reads
  // the current catalog, applies the extension in-memory, then persists the
  // modified file back to the dataset.
  //
  // RAGFlow has no in-place content-update endpoint (verified live; SPEC §3.4),
  // so the persistence is delete-old + upload-new with the same filename. The
  // doc id of `_lorebook-config.json` changes as a side effect — but the lookup
  // is filename-based throughout Lorebook, so this is invisible to callers.
  //
  // Returns the new catalog snapshot.
  extend(input: ExtendCatalogInput): Promise<LorebookCatalog>;
}
