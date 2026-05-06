import { z } from 'zod';

// Shape of `_lorebook-config.json` per SPEC §3.3. Lives in `@/shared/contracts`
// because both manifest (for `lore init` prompts) and dataset-setup (for
// `lore setup-product`'s verify-mode enum diffing) need to read it.
export const LorebookCatalogSchema = z.object({
  product: z.string().min(1),
  projects: z.array(z.string().min(1)).min(1),
  repositories: z.record(z.array(z.string().min(1))),
  doc_types: z.array(z.string().min(1)).min(1).optional(),
});

export type LorebookCatalog = z.infer<typeof LorebookCatalogSchema>;

// What `lore init` shows the user — paired with the dataset id it came from.
export interface ProductCatalogEntry {
  datasetId: string;
  datasetName: string;
  catalog: LorebookCatalog;
}
